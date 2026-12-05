import 'dart:async';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';
import '../home/worker_home_screen.dart';
import 'complete_job_screen.dart';
import 'start_code_sheet.dart';

/// One hired job, for the worker: go to the client -> start with their code -> do the work ->
/// finish (photo, note, payment) -> wait for the client -> rate the client.
class WorkerAssignmentScreen extends StatefulWidget {
  const WorkerAssignmentScreen({super.key, required this.assignmentId});
  final String assignmentId;

  @override
  State<WorkerAssignmentScreen> createState() => _WorkerAssignmentScreenState();
}

class _WorkerAssignmentScreenState extends State<WorkerAssignmentScreen> {
  Assignment? _a;
  FormLabels? _labels;
  Object? _error;
  bool _askedReview = false;
  StreamSubscription<WsEvent>? _sub;
  Timer? _poll;
  Timer? _tick;

  static const _final = {'COMPLETED', 'CANCELLED'};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final app = AppScope.of(context);
      app.serviceForms().then((f) => mounted ? setState(() => _labels = FormLabels(f)) : null, onError: (_) {});
      _sub = app.ws.events.listen((e) {
        if (e.data['assignment_id'] == widget.assignmentId || e.event == WsEvent.reconnected) _load();
      });
      _poll = Timer.periodic(const Duration(seconds: 20), (_) {
        if (!_final.contains(_a?.status)) _load();
      });
      _load();
    });
    // The work timer.
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_a?.status == 'IN_PROGRESS' && mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _poll?.cancel();
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final a = await AppScope.of(context).api.assignment(widget.assignmentId);
      if (!mounted) return;
      setState(() {
        _a = a;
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
      name: a.hirerName?.split(' ').first ?? 'the client',
      dimensions: const {
        'behaviour': 'Behaviour',
        'fair_treatment': 'Fair treatment',
        'workplace_safety': 'Safety at the place',
      },
    );
    if (sent == true) _load();
  }

  Future<void> _navigate(Assignment a) async {
    final label = Uri.encodeComponent(a.addressLine ?? a.localityName ?? 'Client');
    final geo = a.siteLat == null
        ? Uri.parse('geo:0,0?q=$label')
        : Uri.parse('geo:${a.siteLat},${a.siteLng}?q=${a.siteLat},${a.siteLng}($label)');
    if (!await launchUrl(geo)) {
      final web = a.siteLat == null
          ? Uri.parse('https://www.google.com/maps/search/?api=1&query=$label')
          : Uri.parse('https://www.google.com/maps/dir/?api=1&destination=${a.siteLat},${a.siteLng}');
      await launchUrl(web, mode: LaunchMode.externalApplication);
    }
  }

  Future<void> _start() async {
    final started = await showStartCodeSheet(context, widget.assignmentId);
    if (started == true) {
      _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Job started. Good work!')));
      }
    }
  }

  Future<void> _finish(Assignment a) async {
    final done = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => CompleteJobScreen(a: a)));
    if (done == true) _load();
  }

  Future<void> _cantMakeIt(Assignment a) async {
    final reason = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
              child: Text("Why can't you make it?", style: Theme.of(ctx).textTheme.titleLarge),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Text(
                'The client is told at once and can find another worker.',
                style: Theme.of(ctx).textTheme.bodySmall,
              ),
            ),
            for (final (code, label) in const [
              ('SCHEDULE_CONFLICT', 'I am stuck with other work'),
              ('TERMS_CHANGED', 'The job is not what was posted'),
              ('SAFETY_CONCERN', 'I do not feel safe'),
              ('OTHER', 'Other reason'),
            ])
              ListTile(minTileHeight: WorklyShape.touch, title: Text(label), onTap: () => Navigator.pop(ctx, code)),
          ],
        ),
      ),
    );
    if (reason == null || !mounted) return;
    try {
      await AppScope.of(context).api.cancelAssignment(a.id, reason);
      await _load();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  void _backToDuty() {
    Partner.tab.value = 0;
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final a = _a;
    return Scaffold(
      appBar: AppBar(title: const Text('Your job')),
      body: a == null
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
                  _Header(a: a, labels: _labels),
                  const SizedBox(height: 16),
                  ..._body(context, a),
                ],
              ),
            ),
    );
  }

  List<Widget> _body(BuildContext context, Assignment a) {
    final t = Theme.of(context).textTheme;
    switch (a.status) {
      case 'CONFIRMED':
        return [
          _ClientCard(a: a, onNavigate: () => _navigate(a)),
          const SizedBox(height: 12),
          _Details(a: a, labels: _labels),
          const SizedBox(height: 16),
          PrimaryButton('Start job (scan QR or enter code)', icon: Icons.qr_code_scanner, onPressed: _start),
          const SizedBox(height: 8),
          Center(
            child: TextButton(onPressed: () => _cantMakeIt(a), child: const Text("I can't make it")),
          ),
        ];
      case 'IN_PROGRESS':
        final started = a.startedAt;
        final d = started == null ? Duration.zero : DateTime.now().difference(started);
        String two(int n) => n.toString().padLeft(2, '0');
        return [
          CraftCard(
            strong: true,
            child: Column(
              children: [
                Text('Work in progress', style: t.titleMedium),
                const SizedBox(height: 8),
                Semantics(
                  label: 'Time on the job ${d.inHours} hours ${d.inMinutes % 60} minutes',
                  excludeSemantics: true,
                  child: Text(
                    '${two(d.inHours)}:${two(d.inMinutes % 60)}:${two(d.inSeconds % 60)}',
                    style: spec(size: 40, weight: FontWeight.w800).copyWith(color: context.wc.ink),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _Details(a: a, labels: _labels),
          const SizedBox(height: 12),
          _ClientCard(a: a, onNavigate: () => _navigate(a)),
          const SizedBox(height: 16),
          PrimaryButton('Finish job', icon: Icons.task_alt, onPressed: () => _finish(a)),
        ];
      case 'COMPLETION_PENDING':
        return [
          CraftCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Waiting for client verification', style: t.titleMedium),
                const SizedBox(height: 4),
                Text(
                  '${a.hirerName?.split(' ').first ?? 'The client'} checks the work and confirms it in their app.',
                  style: t.bodyMedium,
                ),
                const SizedBox(height: 14),
                ClipRRect(borderRadius: BorderRadius.circular(2), child: const LinearProgressIndicator(minHeight: 4)),
              ],
            ),
          ),
          const SizedBox(height: 16),
          SecondaryButton('Back to on duty', icon: Icons.work_outline, onPressed: _backToDuty),
        ];
      case 'COMPLETED':
        final took = durationLabel(a.startedAt, a.completedAt);
        return [
          SuccessCheck(
            title: 'Job complete!',
            subtitle: [
              '${a.hirerName?.split(' ').first ?? 'The client'} verified your work.',
              if (took.isNotEmpty) 'Completed in $took.',
            ].join(' '),
          ),
          const SizedBox(height: 12),
          Center(child: SpecTag('Earned ${rupees(a.payPaise)}${perUnit(a.payUnit)}', icon: Icons.payments_outlined)),
          const SizedBox(height: 20),
          if (a.review?.canReview == true)
            PrimaryButton(
              'Rate ${a.hirerName?.split(' ').first ?? 'the client'}',
              icon: Icons.star_outline,
              onPressed: _rate,
            ),
          if (a.review?.myScore != null)
            CraftCard(child: Text('You rated this client ${a.review!.myScore}/5. Thank you.', style: t.bodyLarge)),
          const SizedBox(height: 12),
          AccentButton('Back to on duty', icon: Icons.bolt, onPressed: _backToDuty),
        ];
      default:
        return [
          CraftCard(child: Text('This job was cancelled.', style: t.bodyLarge)),
          const SizedBox(height: 16),
          SecondaryButton('Back to on duty', onPressed: _backToDuty),
        ];
    }
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.a, required this.labels});
  final Assignment a;
  final FormLabels? labels;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final issue = labels?.issue(a.tradeCode, a.issueCategory) ?? '';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [StatusBadge(a.status, forWorker: true), SpecTag('${rupees(a.payPaise)}${perUnit(a.payUnit)}')],
        ),
        const SizedBox(height: 10),
        Text(issue.isEmpty ? a.title : issue, style: t.headlineSmall),
      ],
    );
  }
}

class _ClientCard extends StatelessWidget {
  const _ClientCard({required this.a, required this.onNavigate});
  final Assignment a;
  final VoidCallback onNavigate;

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
              InitialsTile(a.hirerName, size: 44),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(a.hirerName ?? 'Client', style: t.titleMedium),
                    Text(
                      [a.addressLine, a.localityName].whereType<String>().where((s) => s.isNotEmpty).join(', '),
                      style: t.bodyMedium?.copyWith(color: c.mutedInk),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (a.siteLat != null) ...[const SizedBox(height: 12), OsmPinMap(point: LatLng(a.siteLat!, a.siteLng!))],
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: SecondaryButton('Navigate', icon: Icons.directions, onPressed: onNavigate),
              ),
              if (a.contactPhone != null) ...[
                const SizedBox(width: 12),
                Expanded(
                  child: SecondaryButton(
                    'Call',
                    icon: Icons.call,
                    onPressed: () => launchUrl(Uri(scheme: 'tel', path: a.contactPhone)),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

/// What the client asked for: photo, description, checklist.
class _Details extends StatelessWidget {
  const _Details({required this.a, required this.labels});
  final Assignment a;
  final FormLabels? labels;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    if (a.description == null && a.checklist.isEmpty && a.beforePhotoUrl == null) return const SizedBox.shrink();
    return CraftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('The job', style: t.titleMedium),
          if (a.beforePhotoUrl != null && a.beforePhotoUrl!.isNotEmpty) ...[
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(WorklyShape.control),
              child: AspectRatio(
                aspectRatio: 16 / 9,
                child: Image.network(
                  a.beforePhotoUrl!,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => ColoredBox(color: c.surface2),
                ),
              ),
            ),
          ],
          if (a.description != null && a.description!.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(a.description!, style: t.bodyLarge),
          ],
          for (final code in a.checklist)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  const Icon(Icons.check, size: 18),
                  const SizedBox(width: 8),
                  Expanded(child: Text(labels?.check(a.tradeCode, code) ?? code, style: t.bodyMedium)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
