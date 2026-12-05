import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:latlong2/latlong.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:workly_core/workly_core.dart';

/// One job, live: searching -> worker on the way (QR + start code) -> in progress ->
/// check the work and pay -> completed (rate, repost). Updates from the WebSocket; a slow
/// poll and pull-to-refresh cover a lost socket.
class ClientAssignmentScreen extends StatefulWidget {
  const ClientAssignmentScreen({super.key, required this.jobId, this.assignmentId});
  final String jobId;

  /// A project can hire several workers: open this one. Else the job's current hire.
  final String? assignmentId;

  @override
  State<ClientAssignmentScreen> createState() => _ClientAssignmentScreenState();
}

class _ClientAssignmentScreenState extends State<ClientAssignmentScreen> {
  Job? _job;
  Assignment? _a;
  Object? _error;
  bool _busy = false;
  bool _askedReview = false;
  StreamSubscription<WsEvent>? _sub;
  Timer? _poll;

  static const _final = {'COMPLETED', 'CANCELLED', 'EXPIRED', 'CLOSED'};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final app = AppScope.of(context);
      _sub = app.ws.events.listen((e) {
        final forThisJob = e.data['job_id'] == widget.jobId || (_a != null && e.data['assignment_id'] == _a!.id);
        if (forThisJob || e.event == WsEvent.reconnected) _load();
      });
      _poll = Timer.periodic(const Duration(seconds: 20), (_) {
        if (!_final.contains(_status)) _load();
      });
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  String get _status => _a?.status ?? _job?.status ?? '';

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    try {
      final job = await api.job(widget.jobId);
      String? id = widget.assignmentId;
      if (id == null) {
        final hires = (await api.assignments()).where((x) => x.jobId == widget.jobId).toList();
        id = (hires.where((x) => x.status != 'CANCELLED').firstOrNull ?? hires.firstOrNull)?.id;
      }
      final detail = id == null ? null : await api.assignment(id);
      if (!mounted) return;
      setState(() {
        _job = job;
        _a = detail;
        _error = null;
      });
      _maybeAskReview();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _maybeAskReview() {
    final a = _a;
    if (_askedReview || a == null || a.status != 'COMPLETED' || a.review?.canReview != true) return;
    _askedReview = true;
    _rate();
  }

  Future<void> _rate() async {
    final a = _a;
    if (a == null) return;
    final sent = await showRateSheet(
      context,
      assignmentId: a.id,
      name: a.workerName?.split(' ').first ?? 'the worker',
      dimensions: const {'quality': 'Quality of work', 'punctuality': 'Punctuality', 'behaviour': 'Behaviour'},
    );
    if (sent == true) _load();
  }

  Future<void> _run(Future<void> Function() action, {String? done}) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted && done != null) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
      await _load();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel this job?'),
        content: const Text('Nearby workers will stop seeing it.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep it')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Cancel job')),
        ],
      ),
    );
    if (yes == true && mounted) {
      await _run(() => AppScope.of(context).api.cancelJob(widget.jobId), done: 'Job cancelled.');
    }
  }

  Future<void> _cancelWorker(Assignment a) async {
    final reason = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Text(
                'Why do you cancel ${a.workerName?.split(' ').first ?? 'the worker'}?',
                style: Theme.of(ctx).textTheme.titleLarge,
              ),
            ),
            for (final (code, label) in const [
              ('JOB_NO_LONGER_NEEDED', 'I do not need the work now'),
              ('FOUND_OTHER_WORKER', 'I found another worker'),
              ('SCHEDULE_CONFLICT', 'The time does not suit me'),
              ('SAFETY_CONCERN', 'I do not feel safe'),
              ('OTHER', 'Other reason'),
            ])
              ListTile(minTileHeight: WorklyShape.touch, title: Text(label), onTap: () => Navigator.pop(ctx, code)),
          ],
        ),
      ),
    );
    if (reason != null && mounted) {
      await _run(() => AppScope.of(context).api.cancelAssignment(a.id, reason), done: 'The worker was told.');
    }
  }

  Future<void> _repost() async {
    final api = AppScope.of(context).api;
    setState(() => _busy = true);
    try {
      final job = await api.repostJob(widget.jobId);
      if (!mounted) return;
      await Navigator.of(context)
          .pushReplacement(MaterialPageRoute<void>(builder: (_) => ClientAssignmentScreen(jobId: job.id)));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final job = _job;
    return Scaffold(
      appBar: AppBar(title: const Text('Your job')),
      body: job == null
          ? Center(
              child: _error == null
                  ? const CircularProgressIndicator()
                  : Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load this job.'),
                          const SizedBox(height: 12),
                          SecondaryButton('Try again', onPressed: _load, expand: false),
                        ],
                      ),
                    ),
            )
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  _Header(job: job, status: _status),
                  const SizedBox(height: 16),
                  ..._body(context, job, _a),
                ],
              ),
            ),
    );
  }

  List<Widget> _body(BuildContext context, Job job, Assignment? a) {
    final api = AppScope.of(context).api;
    switch (_status) {
      case 'DRAFT':
        return [
          const _Note('This job is not posted yet.'),
          const SizedBox(height: 16),
          AccentButton(
            'Post job now',
            icon: Icons.bolt,
            busy: _busy,
            onPressed: () => _run(() => api.publishJob(job.id)),
          ),
        ];
      case 'OPEN' || 'PARTIALLY_FILLED':
        return [
          _Searching(job: job),
          const SizedBox(height: 16),
          _Milestones(job: job, a: a),
          const SizedBox(height: 16),
          if (job.lat != null) OsmPinMap(point: LatLng(job.lat!, job.lng!), height: 160),
          const SizedBox(height: 16),
          SecondaryButton('Cancel job', icon: Icons.close, busy: _busy, onPressed: _cancel),
        ];
      case 'CONFIRMED':
        return [
          if (a != null) _WorkerCard(a: a),
          const SizedBox(height: 16),
          if (a?.startCode != null) _StartCard(code: a!.startCode!, qr: a.qrToken ?? a.startCode!),
          const SizedBox(height: 16),
          _Milestones(job: job, a: a),
          if (a != null) ...[
            const SizedBox(height: 8),
            Center(
              child: TextButton(
                onPressed: _busy ? null : () => _cancelWorker(a),
                child: const Text('Cancel this worker'),
              ),
            ),
          ],
        ];
      case 'IN_PROGRESS':
        // Focused mode: only what matters while the work happens.
        return [_WorkCockpit(a: a, job: job), const SizedBox(height: 16), _Milestones(job: job, a: a)];
      case 'COMPLETION_PENDING':
        return [
          if (a != null) _Proof(a: a),
          const SizedBox(height: 16),
          const _PayNote(),
          const SizedBox(height: 16),
          PrimaryButton(
            'Verify & complete job',
            icon: Icons.verified_outlined,
            busy: _busy,
            onPressed: a == null
                ? null
                : () => _run(() => api.verifyCompletion(a.id), done: 'Job completed. Thank you!'),
          ),
          if (a?.contactPhone != null) ...[
            const SizedBox(height: 12),
            SecondaryButton(
              'Call ${a!.workerName ?? 'worker'}',
              icon: Icons.call,
              onPressed: () => _call(a.contactPhone!),
            ),
          ],
        ];
      case 'COMPLETED':
        final took = durationLabel(a?.startedAt, a?.completedAt);
        return [
          SuccessCheck(
            title: 'Job completed',
            subtitle: [
              if (took.isNotEmpty) 'Completed in $took',
              if (a?.workerName != null) 'by ${a!.workerName}',
            ].join(' '),
          ),
          const SizedBox(height: 20),
          if (a?.review?.canReview == true) ...[
            PrimaryButton(
              'Rate ${a!.workerName?.split(' ').first ?? 'the worker'}',
              icon: Icons.star_outline,
              onPressed: _rate,
            ),
            const SizedBox(height: 12),
          ],
          if (a?.review?.myScore != null) ...[
            _Note('You rated this job ${a!.review!.myScore}/5. Thank you.'),
            const SizedBox(height: 12),
          ],
          AccentButton('Book again', icon: Icons.replay, busy: _busy, onPressed: _repost),
          const SizedBox(height: 20),
          if (a != null) _Proof(a: a),
          const SizedBox(height: 16),
          _Timeline(job: job, a: a),
        ];
      default: // CANCELLED, EXPIRED, CLOSED
        return [
          _Note(_status == 'EXPIRED' ? 'No worker took this job in time.' : 'This job is closed.'),
          const SizedBox(height: 16),
          if (job.canRepost) SecondaryButton('Repost this job', icon: Icons.replay, busy: _busy, onPressed: _repost),
        ];
    }
  }
}

Future<void> _call(String phone) => launchUrl(Uri(scheme: 'tel', path: phone));

class _Header extends StatelessWidget {
  const _Header({required this.job, required this.status});
  final Job job;
  final String status;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            StatusBadge(status),
            SpecTag(rupees(job.payPaise) + perUnit(job.payUnit) + (job.payNegotiable ? ' · negotiable' : '')),
            if (job.localityName != null) SpecTag(job.localityName!, icon: Icons.place),
          ],
        ),
        const SizedBox(height: 10),
        Text(job.title, style: t.headlineSmall),
      ],
    );
  }
}

class _Note extends StatelessWidget {
  const _Note(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => CraftCard(child: Text(text, style: Theme.of(context).textTheme.bodyLarge));
}

class _Searching extends StatelessWidget {
  const _Searching({required this.job});
  final Job job;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final trade = (job.tradeLabel ?? 'worker').toLowerCase();
    return CraftCard(
      strong: true,
      child: Column(
        children: [
          const RadarSearch(size: 160),
          const SizedBox(height: 8),
          Text(
            'Finding ${trade}s near ${job.localityName ?? 'you'}…',
            style: t.titleMedium,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 4),
          Text(
            'Workers on duty nearby can see your job now. The first one to accept comes to you.',
            style: t.bodyMedium,
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}

/// Staged progress, so waiting never feels like a black hole.
class _Milestones extends StatelessWidget {
  const _Milestones({required this.job, required this.a});
  final Job job;
  final Assignment? a;

  String _time(DateTime? d) =>
      d == null ? '' : '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final a = this.a;
    final trade = (job.tradeLabel ?? 'worker').toLowerCase();
    final first = a?.workerName?.split(' ').first;
    final status = a?.status ?? job.status;
    final reached = switch (status) {
      'OPEN' || 'PARTIALLY_FILLED' => 2,
      'CONFIRMED' => 4,
      'IN_PROGRESS' => 5,
      'COMPLETION_PENDING' => 6,
      'COMPLETED' => 7,
      _ => 1,
    };
    final steps = <(String, String)>[
      ('Job posted', _time(job.createdAt)),
      ('Notifying nearby ${trade}s', ''),
      (first == null ? 'A worker accepts' : '$first accepted', _time(a?.createdAt)),
      (
        a?.workerDistanceKm == null ? 'On the way' : 'On the way · ${a!.workerDistanceKm!.toStringAsFixed(1)} km away',
        '',
      ),
      ('Work started', _time(a?.startedAt)),
      ('Check the work and pay', ''),
      ('Done', _time(a?.completedAt)),
    ];
    return CraftCard(
      child: Column(
        children: [
          for (var i = 0; i < steps.length; i++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  Icon(
                    i + 1 < reached
                        ? Icons.check_circle
                        : i + 1 == reached
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    size: 20,
                    color: i + 1 <= reached ? c.ink : c.border,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      steps[i].$1,
                      style: (i + 1 == reached ? t.titleSmall : t.bodyMedium)?.copyWith(
                        color: i + 1 <= reached ? c.ink : c.mutedInk,
                      ),
                    ),
                  ),
                  if (steps[i].$2.isNotEmpty && i + 1 <= reached) SpecTag(steps[i].$2),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// IN_PROGRESS on the client phone: elapsed time, the job, and one way to reach the worker.
class _WorkCockpit extends StatefulWidget {
  const _WorkCockpit({required this.a, required this.job});
  final Assignment? a;
  final Job job;

  @override
  State<_WorkCockpit> createState() => _WorkCockpitState();
}

class _WorkCockpitState extends State<_WorkCockpit> {
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final a = widget.a;
    final started = a?.startedAt;
    final d = started == null ? Duration.zero : DateTime.now().difference(started);
    String two(int n) => n.toString().padLeft(2, '0');
    return CraftCard(
      strong: true,
      child: Column(
        children: [
          Text('${a?.workerName?.split(' ').first ?? 'The worker'} is working', style: t.titleMedium),
          const SizedBox(height: 6),
          Semantics(
            label: 'Time on the job ${d.inHours} hours ${d.inMinutes % 60} minutes',
            excludeSemantics: true,
            child: Text(
              '${two(d.inHours)}:${two(d.inMinutes % 60)}:${two(d.inSeconds % 60)}',
              style: spec(size: 40, weight: FontWeight.w800).copyWith(color: c.ink),
            ),
          ),
          const SizedBox(height: 4),
          Text('You pay in person when the work is done.', style: t.bodySmall?.copyWith(color: c.mutedInk)),
          if (a?.contactPhone != null) ...[
            const SizedBox(height: 14),
            SecondaryButton(
              'Call ${a!.workerName?.split(' ').first ?? 'worker'}',
              icon: Icons.call,
              onPressed: () => _call(a.contactPhone!),
            ),
          ],
        ],
      ),
    );
  }
}

class _WorkerCard extends StatelessWidget {
  const _WorkerCard({required this.a});
  final Assignment a;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return CraftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              InitialsTile(a.workerName, size: 52),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(a.workerName ?? 'Your worker', style: t.titleMedium),
                    Text(
                      [
                        a.workerTradeLabel ?? a.tradeCode ?? '',
                        if (a.workerExperienceYears != null) '${a.workerExperienceYears} years',
                        if (a.workerDistanceKm != null) '${a.workerDistanceKm!.toStringAsFixed(1)} km away',
                      ].where((s) => s.isNotEmpty).join(' · '),
                      style: t.bodySmall?.copyWith(color: c.mutedInk),
                    ),
                  ],
                ),
              ),
              if (a.workerRating != null) RatingStars(value: a.workerRating!, size: 20, label: 'Worker rating'),
            ],
          ),
          if (a.contactPhone != null) ...[
            const SizedBox(height: 14),
            PrimaryButton(
              'Call ${a.workerName?.split(' ').first ?? 'worker'}',
              icon: Icons.call,
              onPressed: () => _call(a.contactPhone!),
            ),
          ],
        ],
      ),
    );
  }
}

/// The handshake: the worker scans the QR or types the 6 digits to start the job.
class _StartCard extends StatelessWidget {
  const _StartCard({required this.code, required this.qr});
  final String code, qr;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return CraftCard(
      strong: true,
      child: Column(
        children: [
          Text('Start code', style: t.titleMedium),
          const SizedBox(height: 4),
          Text(
            'Show this QR or code to your worker when they arrive.',
            textAlign: TextAlign.center,
            style: t.bodyMedium,
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFFFF), // QR needs the strongest contrast, also in dark mode
              borderRadius: BorderRadius.circular(WorklyShape.control),
              border: Border.all(color: c.ink, width: WorklyShape.border),
            ),
            child: QrImageView(
              data: qr,
              size: 220,
              backgroundColor: const Color(0xFFFFFFFF),
              eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF151412)),
              dataModuleStyle: const QrDataModuleStyle(
                dataModuleShape: QrDataModuleShape.square,
                color: Color(0xFF151412),
              ),
              semanticsLabel: 'QR code to start the job',
            ),
          ),
          const SizedBox(height: 16),
          Semantics(
            label: 'Start code ${code.split('').join(' ')}',
            excludeSemantics: true,
            child: Text(
              code.split('').join(' '),
              style: spec(size: 36, weight: FontWeight.w800).copyWith(color: c.ink),
            ),
          ),
          const SizedBox(height: 8),
          TextButton.icon(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: code));
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Start code copied.')));
            },
            icon: const Icon(Icons.copy, size: 18),
            label: const Text('Copy code'),
          ),
        ],
      ),
    );
  }
}

class _Timeline extends StatelessWidget {
  const _Timeline({required this.job, required this.a});
  final Job job;
  final Assignment? a;

  String _time(DateTime? d) =>
      d == null ? '' : '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final steps = <(String, DateTime?)>[
      ('Job posted', job.createdAt),
      ('Worker confirmed', a?.createdAt),
      ('Work started', a?.startedAt),
      ('Work completed', a?.completedAt),
    ];
    return CraftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(a?.status == 'IN_PROGRESS' ? 'Work in progress' : 'Timeline', style: t.titleMedium),
          const SizedBox(height: 12),
          for (final (label, at) in steps)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Icon(
                    at != null ? Icons.check_box : Icons.check_box_outline_blank,
                    size: 20,
                    color: at != null ? c.ink : c.mutedInk,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(label, style: t.bodyMedium?.copyWith(color: at != null ? c.ink : c.mutedInk)),
                  ),
                  if (at != null) SpecTag(_time(at)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Proof extends StatelessWidget {
  const _Proof({required this.a});
  final Assignment a;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return CraftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${a.workerName ?? 'The worker'} finished the work', style: t.titleMedium),
          if (a.afterPhotoUrl != null) ...[
            const SizedBox(height: 12),
            ClipRRect(
              borderRadius: BorderRadius.circular(WorklyShape.control),
              child: AspectRatio(
                aspectRatio: 4 / 3,
                child: Image.network(
                  a.afterPhotoUrl!,
                  fit: BoxFit.cover,
                  semanticLabel: 'After photo of the work',
                  errorBuilder: (_, _, _) => Container(
                    color: c.surface2,
                    alignment: Alignment.center,
                    child: const Text('Photo not available'),
                  ),
                ),
              ),
            ),
          ],
          if (a.completionNote != null) ...[
            const SizedBox(height: 12),
            Text('Work summary', style: t.labelMedium?.copyWith(color: c.mutedInk)),
            const SizedBox(height: 4),
            Text(a.completionNote!, style: t.bodyLarge),
          ],
        ],
      ),
    );
  }
}

class _PayNote extends StatelessWidget {
  const _PayNote();
  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return CraftCard(
      color: c.marigoldSoft,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.payments_outlined, color: c.marigoldSoftFg),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              'Pay the worker directly via Cash or UPI, then verify completion.',
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: c.marigoldSoftFg),
            ),
          ),
        ],
      ),
    );
  }
}
