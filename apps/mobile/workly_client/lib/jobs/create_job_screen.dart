import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:workly_core/workly_core.dart';

import '../session.dart';
import 'open_job.dart';

enum JobKind { now, project, regular }

/// Post a job in 3 short steps, one decision at a time:
/// 1. what kind of help and the problem (chips), 2. details (photo, money, timing), 3. the place.
/// The primary action is pinned to the bottom; above "Post" a line shows the workers nearby.
/// Sign-in is asked only when the client taps Post.
class CreateJobScreen extends StatefulWidget {
  const CreateJobScreen({super.key, required this.form});
  final ServiceFormConfig form;

  @override
  State<CreateJobScreen> createState() => _CreateJobScreenState();
}

class _CreateJobScreenState extends State<CreateJobScreen> {
  static const defaultInstantPaise = 50000; // ₹500, sent as "negotiable" when the client leaves it empty

  int _step = 1;
  JobKind _kind = JobKind.now;
  String? _issue;
  final _checklist = <String>{};
  final _description = TextEditingController();
  final _budget = TextEditingController();
  final _address = TextEditingController();
  int _arriveWithin = 60;
  DateTime _start = DateTime.now().add(const Duration(days: 1));
  int _days = 2;
  int _openings = 1;
  String _employment = 'FULL_TIME';

  String? _photoId;
  String? _photoPath;
  bool _uploading = false;

  LatLng? _point;
  Locality? _locality;
  Supply? _supply;
  Timer? _lookup;
  bool _posting = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final app = AppScope.of(context);
      if (app.here.value == null && app.locality.value == null) await app.locate();
      if (!mounted) return;
      final loc = app.locality.value;
      setState(() {
        _point = app.here.value ?? (loc == null ? null : LatLng(loc.lat, loc.lng));
        _locality = loc;
      });
      _loadSupply();
    });
  }

  @override
  void dispose() {
    _lookup?.cancel();
    _description.dispose();
    _budget.dispose();
    _address.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- helpers
  int? get _budgetPaise {
    final rupees = int.tryParse(_budget.text.trim());
    return rupees == null || rupees <= 0 ? null : rupees * 100;
  }

  String get _payUnit => switch (_kind) {
    JobKind.now => 'JOB',
    JobKind.project => 'DAY',
    JobKind.regular => 'MONTH',
  };

  /// Project and regular jobs need a real budget; instant jobs may leave it open.
  bool get _detailsOk => _kind == JobKind.now || _budgetPaise != null;

  String get _title {
    final trade = widget.form.tradeLabel;
    final issue = widget.form.issueLabel(_issue);
    return switch (_kind) {
      JobKind.now => issue.isEmpty ? '$trade needed now' : '$issue · $trade',
      JobKind.project => '${issue.isEmpty ? trade : '$issue · $trade'} for $_days day${_days == 1 ? '' : 's'}',
      JobKind.regular => '${_employmentLabel(_employment)} $trade',
    };
  }

  static String _employmentLabel(String e) => switch (e) {
    'PART_TIME' => 'Part-time',
    'CONTRACT' => 'Contract',
    _ => 'Full-time',
  };

  Future<void> _loadSupply() async {
    final p = _point;
    if (p == null) return;
    try {
      final s = await AppScope.of(context).api.supply(widget.form.tradeCode, p.latitude, p.longitude);
      if (mounted) setState(() => _supply = s);
    } catch (_) {
      // the reassurance line is optional
    }
  }

  void _pointChanged(LatLng p) {
    _point = p;
    _lookup?.cancel();
    _lookup = Timer(const Duration(milliseconds: 400), () async {
      try {
        final loc = await AppScope.of(context).api.nearestLocality(p.latitude, p.longitude);
        if (mounted) setState(() => _locality = loc);
      } catch (_) {
        // keep the last label
      }
      _loadSupply();
    });
  }

  Future<void> _pickPhoto() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_camera),
              title: const Text('Take a photo'),
              onTap: () => Navigator.pop(ctx, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.pop(ctx, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;
    final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 70);
    if (file == null || !mounted) return;
    setState(() {
      _photoPath = file.path;
      _photoId = null; // uploaded at Post time, after sign-in
    });
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _start,
      firstDate: now,
      lastDate: now.add(const Duration(days: 90)),
    );
    if (d != null) setState(() => _start = d);
  }

  // ---------------------------------------------------------------- post
  Future<void> _post() async {
    final point = _point;
    final loc = _locality;
    if (point == null || loc == null) return;
    if (!await ensureClientReady(context, reason: 'Sign in to post your job. Your details stay as you entered them.')) {
      return;
    }
    if (!mounted) return;
    setState(() => _posting = true);
    final api = AppScope.of(context).api;
    String? draftId;
    try {
      if (_photoPath != null && _photoId == null) {
        setState(() => _uploading = true);
        final (id, _) = await api.uploadPhoto(_photoPath!);
        _photoId = id;
        if (mounted) setState(() => _uploading = false);
      }
      final Job draft;
      if (_kind == JobKind.now) {
        draft = await api.createInstantJob(
          tradeCode: widget.form.tradeCode,
          title: _title,
          localityId: loc.id,
          lat: point.latitude,
          lng: point.longitude,
          payPaise: _budgetPaise ?? defaultInstantPaise,
          payNegotiable: _budgetPaise == null,
          arriveWithinMin: _arriveWithin,
          issueCategory: _issue,
          checklist: _checklist.toList(),
          description: _description.text.trim(),
          addressLine: _address.text.trim(),
          beforePhotoMediaId: _photoId,
        );
      } else {
        final start = DateTime(_start.year, _start.month, _start.day, 9);
        draft = await api.createScheduledJob(
          demandType: _kind == JobKind.project ? 'PROJECT' : 'EMPLOYMENT',
          tradeCode: widget.form.tradeCode,
          title: _title,
          localityId: loc.id,
          lat: point.latitude,
          lng: point.longitude,
          payPaise: _budgetPaise!,
          payUnit: _payUnit,
          payNegotiable: false,
          openings: _openings,
          startAt: start,
          durationDays: _kind == JobKind.project ? _days : null,
          employmentType: _kind == JobKind.regular ? _employment : null,
          issueCategory: _issue,
          checklist: _checklist.toList(),
          description: _description.text.trim(),
          addressLine: _address.text.trim(),
        );
      }
      draftId = draft.id;
      final job = await api.publishJob(draft.id);
      if (!mounted) return;
      final nav = Navigator.of(context);
      nav.pop();
      await openJob(nav.context, job);
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'DAILY_JOB_LIMIT_REACHED') {
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            icon: const Icon(Icons.event_busy, size: 32),
            title: const Text('Daily limit reached'),
            content: const Text(
              'You can post up to 5 jobs each day. This keeps the job list fair for workers.\n\n'
              'Please try again tomorrow, or open My Jobs to follow the jobs you already posted.',
            ),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
          ),
        );
      } else {
        showError(context, e);
        if (draftId != null) {
          ScaffoldMessenger.of(context)
              .showSnackBar(const SnackBar(content: Text('Your job is saved as a draft in My Jobs.')));
        }
      }
    } finally {
      if (mounted) {
        setState(() {
          _posting = false;
          _uploading = false;
        });
      }
    }
  }

  // ---------------------------------------------------------------- UI
  @override
  Widget build(BuildContext context) {
    const labels = {1: 'The problem', 2: 'The details', 3: 'The place'};
    return PopScope(
      canPop: _step == 1,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _step--);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(widget.form.tradeLabel),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(44),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: StepProgress(step: _step, total: 3, label: labels[_step]!, hint: '${(4 - _step) * 15} sec left'),
            ),
          ),
        ),
        body: switch (_step) {
          1 => _problemStep(context),
          2 => _detailsStep(context),
          _ => _placeStep(context),
        },
        bottomNavigationBar: _bottomBar(context),
      ),
    );
  }

  Widget _bottomBar(BuildContext context) {
    if (_step < 3) {
      return BottomActionBar(
        child: PrimaryButton(
          'Next',
          icon: Icons.arrow_forward,
          onPressed: _step == 2 && !_detailsOk ? null : () => setState(() => _step++),
        ),
      );
    }
    final ready = _point != null && _locality != null;
    final button = _kind == JobKind.now
        ? AccentButton('Post job now', icon: Icons.bolt, busy: _posting, onPressed: ready ? _post : null)
        : PrimaryButton('Post job', icon: Icons.send, busy: _posting, onPressed: ready ? _post : null);
    return BottomActionBar(note: _supplyLine(context), child: button);
  }

  Widget? _supplyLine(BuildContext context) {
    final s = _supply;
    if (s == null) return null;
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final trade = widget.form.tradeLabel.toLowerCase();
    final String text;
    if (s.nearby == 0) {
      text = 'No $trade covers this area yet. You can still post.';
    } else if (_kind == JobKind.now) {
      text = [
        s.availableNow > 0 ? '${s.availableNow} ${trade}s active nearby' : '${s.nearby} ${trade}s nearby',
        if (s.typicalAcceptMin != null) 'Typical response under ${s.typicalAcceptMin} min',
      ].join(' · ');
    } else {
      text = '${s.nearby} ${trade}s nearby can apply';
    }
    return Row(
      children: [
        Icon(Icons.groups_2_outlined, size: 18, color: s.nearby == 0 ? c.mutedInk : c.ink),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: t.labelMedium)),
      ],
    );
  }

  Widget _chip(String label, bool selected, ValueChanged<bool> onSelected, {bool multi = false}) {
    final c = context.wc;
    final style = Theme.of(context).textTheme.labelMedium?.copyWith(color: selected ? c.onInk : c.ink);
    return multi
        ? FilterChip(label: Text(label), selected: selected, labelStyle: style, onSelected: onSelected)
        : ChoiceChip(label: Text(label), selected: selected, labelStyle: style, onSelected: onSelected);
  }

  Widget _problemStep(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('When do you need help?', style: t.titleMedium),
        const SizedBox(height: 10),
        _KindCard(
          icon: Icons.bolt,
          title: 'Now',
          subtitle: 'A nearby worker comes within the hour',
          selected: _kind == JobKind.now,
          onTap: () => setState(() => _kind = JobKind.now),
        ),
        const SizedBox(height: 8),
        _KindCard(
          icon: Icons.date_range,
          title: 'Project',
          subtitle: 'Work over one or more days, from a date you choose',
          selected: _kind == JobKind.project,
          onTap: () => setState(() => _kind = JobKind.project),
        ),
        const SizedBox(height: 8),
        _KindCard(
          icon: Icons.work_history_outlined,
          title: 'Regular job',
          subtitle: 'Hire someone full-time, part-time or on contract',
          selected: _kind == JobKind.regular,
          onTap: () => setState(() => _kind = JobKind.regular),
        ),
        const SizedBox(height: 24),
        Text('What is the problem?', style: t.titleMedium),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final i in widget.form.issues)
              _chip(i.label, _issue == i.code, (on) => setState(() => _issue = on ? i.code : null)),
          ],
        ),
        const SizedBox(height: 24),
        Text('Anything else? (tap all that apply)', style: t.titleMedium),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final o in widget.form.checklist)
              _chip(
                o.label,
                _checklist.contains(o.code),
                (on) => setState(() => on ? _checklist.add(o.code) : _checklist.remove(o.code)),
                multi: true,
              ),
          ],
        ),
      ],
    );
  }

  Widget _detailsStep(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final budgetLabel = switch (_kind) {
      JobKind.now => 'Your budget (optional)',
      JobKind.project => 'Pay per day',
      JobKind.regular => 'Pay per month',
    };
    final budgetHelp = switch (_kind) {
      JobKind.now =>
        _budgetPaise == null
            ? 'Empty: we show ₹500, open to discussion.'
            : 'You pay the worker directly, in cash or UPI.',
      JobKind.project => 'For each worker, each day.',
      JobKind.regular => 'For each worker, each month.',
    };
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (_kind == JobKind.now) ...[
          Text('Arrive within', style: t.titleMedium),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              for (final m in const [30, 60, 120])
                _chip(m == 120 ? '2 hours' : '$m min', _arriveWithin == m, (_) => setState(() => _arriveWithin = m)),
            ],
          ),
          const SizedBox(height: 24),
        ],
        if (_kind != JobKind.now) ...[
          Text('Start date', style: t.titleMedium),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (label, offset) in const [('Tomorrow', 1), ('In 2 days', 2), ('Next week', 7)])
                _chip(label, _sameDay(_start, DateTime.now().add(Duration(days: offset))), (_) {
                  setState(() => _start = DateTime.now().add(Duration(days: offset)));
                }),
              ActionChip(
                avatar: const Icon(Icons.calendar_month, size: 18),
                label: Text('${_start.day}/${_start.month}/${_start.year}'),
                onPressed: _pickDate,
              ),
            ],
          ),
          const SizedBox(height: 24),
        ],
        if (_kind == JobKind.project) ...[
          Text('How many days?', style: t.titleMedium),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              for (final d in const [1, 2, 3, 5, 7, 15]) _chip('$d', _days == d, (_) => setState(() => _days = d)),
            ],
          ),
          const SizedBox(height: 24),
        ],
        if (_kind == JobKind.regular) ...[
          Text('Type of job', style: t.titleMedium),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              for (final e in const ['FULL_TIME', 'PART_TIME', 'CONTRACT'])
                _chip(_employmentLabel(e), _employment == e, (_) => setState(() => _employment = e)),
            ],
          ),
          const SizedBox(height: 24),
        ],
        if (_kind != JobKind.now) ...[
          Row(
            children: [
              Expanded(child: Text('How many workers?', style: t.titleMedium)),
              IconButton.outlined(
                tooltip: 'Fewer workers',
                onPressed: _openings > 1 ? () => setState(() => _openings--) : null,
                icon: const Icon(Icons.remove),
              ),
              SizedBox(
                width: 40,
                child: Text(
                  '$_openings',
                  textAlign: TextAlign.center,
                  style: spec(size: 18).copyWith(color: c.ink),
                ),
              ),
              IconButton.outlined(
                tooltip: 'More workers',
                onPressed: _openings < 10 ? () => setState(() => _openings++) : null,
                icon: const Icon(Icons.add),
              ),
            ],
          ),
          const SizedBox(height: 24),
        ],
        TextField(
          controller: _budget,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(7)],
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: budgetLabel, prefixText: '₹ ', helperText: budgetHelp),
        ),
        const SizedBox(height: 20),
        Text('Photo of the problem (optional)', style: t.titleMedium),
        const SizedBox(height: 4),
        Text('A photo helps the worker bring the right tools.', style: t.bodySmall?.copyWith(color: c.mutedInk)),
        const SizedBox(height: 10),
        if (_photoPath == null)
          SecondaryButton('Add a photo', icon: Icons.add_a_photo_outlined, onPressed: _pickPhoto)
        else
          CraftCard(
            padding: const EdgeInsets.all(10),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(WorklyShape.control),
                  child: Image.file(File(_photoPath!), cacheWidth: 160, width: 72, height: 72, fit: BoxFit.cover),
                ),
                const SizedBox(width: 12),
                Expanded(child: Text(_uploading ? 'Uploading…' : 'Photo added', style: t.bodyMedium)),
                TextButton(onPressed: _pickPhoto, child: const Text('Change')),
              ],
            ),
          ),
        const SizedBox(height: 20),
        TextField(
          controller: _description,
          maxLength: 500,
          minLines: 2,
          maxLines: 4,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            labelText: 'Anything to add? (optional)',
            hintText: 'Kitchen tap drips all night',
          ),
        ),
      ],
    );
  }

  static bool _sameDay(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

  Widget _placeStep(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final point = _point;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Where should the worker come?', style: t.titleMedium),
        const SizedBox(height: 4),
        Text(
          'Move the map so the pin is on the place. Workers see only the area until you hire them.',
          style: t.bodySmall?.copyWith(color: c.mutedInk),
        ),
        const SizedBox(height: 12),
        if (point == null)
          const SizedBox(height: 300, child: Center(child: CircularProgressIndicator()))
        else
          OsmMapPicker(initial: point, onChanged: _pointChanged, height: 300),
        const SizedBox(height: 12),
        Row(
          children: [
            const Icon(Icons.place, size: 18),
            const SizedBox(width: 6),
            Expanded(child: Text(_locality?.label ?? 'Finding the area…', style: t.labelLarge)),
          ],
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _address,
          maxLength: 200,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            labelText: 'House number and landmark (optional)',
            helperText: 'Shared only with the worker you hire.',
          ),
        ),
        const SizedBox(height: 8),
        CraftCard(
          color: c.surface2,
          padding: const EdgeInsets.all(12),
          child: Text(_title, style: t.titleSmall),
        ),
      ],
    );
  }
}

class _KindCard extends StatelessWidget {
  const _KindCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });
  final IconData icon;
  final String title, subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Semantics(
      selected: selected,
      button: true,
      label: '$title. $subtitle',
      excludeSemantics: true,
      child: CraftCard(
        strong: selected,
        padding: const EdgeInsets.all(14),
        onTap: onTap,
        child: Row(
          children: [
            Icon(icon, color: c.ink),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: t.titleMedium),
                  Text(subtitle, style: t.bodySmall?.copyWith(color: c.mutedInk)),
                ],
              ),
            ),
            Icon(selected ? Icons.radio_button_checked : Icons.radio_button_off, color: c.ink),
          ],
        ),
      ),
    );
  }
}
