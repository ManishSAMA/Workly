import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';
import '../jobs/worker_job_detail_screen.dart';
import 'worker_extras.dart';

/// Labels for issue and checklist codes, from the service forms (cached in AppState).
class FormLabels {
  FormLabels(this.forms);
  final List<ServiceFormConfig> forms;

  ServiceFormConfig? _form(String? trade) => forms.where((f) => f.tradeCode == trade).firstOrNull;
  String issue(String? trade, String? code) => _form(trade)?.issueLabel(code) ?? '';
  String check(String? trade, String code) =>
      _form(trade)?.checklist.where((c) => c.code == code).map((c) => c.label).firstOrNull ?? code;
}

/// The duty card, then (on duty) nearby open jobs in the worker's trades as a map or a list.
/// Live: job.created adds jobs, job.claimed removes them.
class WorkerHomeScreen extends StatefulWidget {
  const WorkerHomeScreen({super.key});
  @override
  State<WorkerHomeScreen> createState() => _WorkerHomeScreenState();
}

class _WorkerHomeScreenState extends State<WorkerHomeScreen> {
  List<Job>? _jobs;
  FormLabels? _labels;
  bool _map = false;
  bool _projects = false; // Now (instant, on duty) | Projects (apply)
  final _projectKey = GlobalKey<ProjectFeedState>();
  bool _switching = false;
  Object? _error;
  StreamSubscription<WsEvent>? _sub;

  @override
  void initState() {
    super.initState();
    Partner.onDuty.addListener(_dutyChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final app = AppScope.of(context);
      _sub = app.ws.events.listen(_onEvent);
      app.serviceForms().then((f) => mounted ? setState(() => _labels = FormLabels(f)) : null, onError: (_) {});
      if (Partner.onDuty.value) await _announce(true);
    });
  }

  @override
  void dispose() {
    Partner.onDuty.removeListener(_dutyChanged);
    _sub?.cancel();
    super.dispose();
  }

  void _dutyChanged() => setState(() {});

  void _onEvent(WsEvent e) {
    if (!Partner.onDuty.value) return;
    switch (e.event) {
      case 'job.created':
        _loadJobs();
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text('New job nearby: ${e.data['title'] ?? ''}')));
      case 'job.claimed':
        setState(() => _jobs?.removeWhere((j) => j.id == e.data['job_id']));
      case WsEvent.reconnected:
        _loadJobs();
    }
  }

  /// Tell the server where we are and that we want live jobs (WebSocket), then load the feed.
  Future<void> _announce(bool on) async {
    final app = AppScope.of(context);
    if (on) await app.locate();
    final here = app.here.value;
    app.ws.send({
      'type': 'duty',
      'on_duty': on,
      if (here != null) ...{'lat': here.latitude, 'lng': here.longitude},
      'trades': Partner.profile.value?.tradeCodes ?? const <String>[],
    });
    if (on) await _loadJobs();
  }

  Future<void> _toggle(bool on) async {
    setState(() => _switching = true);
    try {
      await AppScope.of(context).api.setAvailable(on); // stored flag: dispatch offers
      Partner.onDuty.value = on;
      await _announce(on); // live flag: WebSocket pushes
      if (!on) setState(() => _jobs = null);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _switching = false);
    }
  }

  Future<void> _loadJobs() async {
    final app = AppScope.of(context);
    final here = app.here.value;
    try {
      final jobs = await app.api.nearbyJobs(lat: here?.latitude, lng: here?.longitude);
      if (mounted) {
        setState(() {
          _jobs = jobs;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _open(Job job) async {
    final labels = _labels ?? FormLabels(const []);
    final taken = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => WorkerJobDetailScreen(job: job, labels: labels),
      ),
    );
    if (taken == true || mounted) _loadJobs();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final on = Partner.onDuty.value;
    final name = Partner.profile.value?.displayName.split(' ').first ?? '';
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: () async {
          if (_projects) {
            await _projectKey.currentState?.reload();
          } else if (on) {
            await _loadJobs();
          }
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            Row(
              children: [
                Expanded(child: Text('Namaste, $name', style: t.headlineSmall)),
                NotificationBell(onOpenAssignment: openWorkerAssignment),
              ],
            ),
            const SizedBox(height: 8),
            const ActiveWorkBanner(),
            _DutyCard(on: on, busy: _switching, onChanged: _toggle),
            const SizedBox(height: 20),
            const OffersStrip(),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Now'), icon: Icon(Icons.bolt)),
                ButtonSegment(value: true, label: Text('Projects'), icon: Icon(Icons.date_range)),
              ],
              selected: {_projects},
              showSelectedIcon: false,
              style: SegmentedButton.styleFrom(
                minimumSize: const Size.fromHeight(WorklyShape.touch),
                selectedBackgroundColor: context.wc.ink,
                selectedForegroundColor: context.wc.onInk,
                side: BorderSide(color: context.wc.ink, width: WorklyShape.border),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
              ),
              onSelectionChanged: (sel) => setState(() => _projects = sel.first),
            ),
            const SizedBox(height: 16),
            if (_projects) ProjectFeed(key: _projectKey) else if (!on) const _OffDuty() else ..._onDuty(context),
          ],
        ),
      ),
    );
  }

  List<Widget> _onDuty(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    final jobs = _jobs;
    return [
      Row(
        children: [
          Expanded(child: Text('Jobs near you', style: t.titleLarge)),
          SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, icon: Icon(Icons.view_list), tooltip: 'List'),
              ButtonSegment(value: true, icon: Icon(Icons.map_outlined), tooltip: 'Map'),
            ],
            selected: {_map},
            showSelectedIcon: false,
            style: SegmentedButton.styleFrom(
              selectedBackgroundColor: c.ink,
              selectedForegroundColor: c.onInk,
              side: BorderSide(color: c.ink, width: WorklyShape.border),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
            ),
            onSelectionChanged: (s) => setState(() => _map = s.first),
          ),
        ],
      ),
      const SizedBox(height: 12),
      if (_error != null)
        CraftCard(child: Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load jobs.'))
      else if (jobs == null)
        const Padding(
          padding: EdgeInsets.all(32),
          child: Center(child: CircularProgressIndicator()),
        )
      else if (_map)
        _JobsMap(jobs: jobs, here: AppScope.of(context).here.value, onOpen: _open)
      else if (jobs.isEmpty)
        CraftCard(
          child: Text(
            'No open jobs in your trades nearby right now. New jobs appear here the moment a client posts them.',
            style: t.bodyLarge,
          ),
        )
      else
        for (final j in jobs)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: JobCard(job: j, labels: _labels, onTap: () => _open(j)),
          ),
    ];
  }
}

/// Green when on duty (DESIGN.md: green only for "available" / "on duty").
class _DutyCard extends StatelessWidget {
  const _DutyCard({required this.on, required this.busy, required this.onChanged});
  final bool on, busy;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final fg = on ? c.onInk : c.ink; // paper on green (light), charcoal on light green (dark)
    return Semantics(
      toggled: on,
      label: on ? 'On duty. Double tap to go off duty.' : 'Off duty. Double tap to go on duty.',
      excludeSemantics: true,
      child: GestureDetector(
        onTap: busy ? null : () => onChanged(!on),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: on ? c.green : c.surface,
            borderRadius: BorderRadius.circular(WorklyShape.card),
            border: Border.all(color: c.ink, width: WorklyShape.instantBorder),
            boxShadow: [BoxShadow(color: c.ink, offset: WorklyShape.shadow)],
          ),
          child: Row(
            children: [
              Icon(on ? Icons.radio_button_checked : Icons.power_settings_new, color: fg, size: 28),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(on ? 'On duty' : 'Go on duty', style: t.titleLarge?.copyWith(color: fg)),
                    Text(
                      on ? 'New jobs nearby come to you live.' : 'Tap to start getting jobs near you.',
                      style: t.bodyMedium?.copyWith(color: fg),
                    ),
                  ],
                ),
              ),
              if (busy)
                SizedBox.square(dimension: 24, child: CircularProgressIndicator(strokeWidth: 2.5, color: fg))
              else
                Switch(
                  value: on,
                  onChanged: onChanged,
                  activeTrackColor: c.onInk.withValues(alpha: 0.35),
                  activeThumbColor: c.onInk,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OffDuty extends StatelessWidget {
  const _OffDuty();
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return CraftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.bedtime_outlined, color: context.wc.mutedInk, size: 32),
          const SizedBox(height: 8),
          Text('You are off duty', style: t.titleMedium),
          const SizedBox(height: 4),
          Text(
            'You will not get any job requests until you go on duty. Go on duty when you are ready to work.',
            style: t.bodyMedium,
          ),
        ],
      ),
    );
  }
}

/// One nearby job: trade, issue, checklist, distance, photo and budget.
class JobCard extends StatelessWidget {
  const JobCard({super.key, required this.job, required this.labels, this.onTap});
  final Job job;
  final FormLabels? labels;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final trade = job.raw['trade_label'] as String? ?? job.tradeCode ?? '';
    final issue = labels?.issue(job.tradeCode, job.issueCategory) ?? '';
    return CraftCard(
      strong: true, // instant job card (DESIGN.md: 2 px ink rule + hard shadow)
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(WorklyShape.control),
            child: SizedBox.square(
              dimension: 72,
              child: job.beforePhotoUrl == null || job.beforePhotoUrl!.isEmpty
                  ? ColoredBox(
                      color: c.surface2,
                      child: Icon(Icons.image_not_supported_outlined, color: c.mutedInk),
                    )
                  : Image.network(
                      job.beforePhotoUrl!,
                      fit: BoxFit.cover,
                      cacheWidth: 160,
                      errorBuilder: (_, _, _) => ColoredBox(color: c.surface2),
                    ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    const SpecTag('Instant', tone: TagTone.marigold, icon: Icons.bolt),
                    SpecTag(trade),
                    if (job.distanceKm != null) SpecTag('${job.distanceKm!.toStringAsFixed(1)} km away'),
                  ],
                ),
                const SizedBox(height: 6),
                Text(issue.isEmpty ? job.title : issue, style: t.titleMedium),
                if (job.checklist.isNotEmpty)
                  Text(
                    job.checklist.map((x) => labels?.check(job.tradeCode, x) ?? x).join(' · '),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.bodySmall?.copyWith(color: c.mutedInk),
                  ),
                const SizedBox(height: 4),
                Text(
                  '${rupees(job.payPaise)}${job.payNegotiable ? ' · negotiable' : ''} · ${job.localityName ?? ''}',
                  style: spec(size: 12).copyWith(color: c.ink),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _JobsMap extends StatelessWidget {
  const _JobsMap({required this.jobs, required this.here, required this.onOpen});
  final List<Job> jobs;
  final LatLng? here;
  final ValueChanged<Job> onOpen;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final located = jobs.where((j) => j.lat != null).toList();
    final center =
        here ?? (located.isEmpty ? const LatLng(28.4595, 77.0266) : LatLng(located.first.lat!, located.first.lng!));
    return Container(
      height: 440,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(WorklyShape.card),
        border: Border.all(color: c.ink, width: WorklyShape.border),
      ),
      child: FlutterMap(
        options: MapOptions(
          initialCenter: center,
          initialZoom: 13,
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
        ),
        children: [
          osmTiles(),
          MarkerLayer(
            markers: [
              if (here != null)
                Marker(
                  point: here!,
                  width: 22,
                  height: 22,
                  child: Container(
                    decoration: BoxDecoration(
                      color: c.green,
                      shape: BoxShape.circle,
                      border: Border.all(color: c.surface, width: 3),
                    ),
                  ),
                ),
              for (final j in located)
                Marker(
                  point: LatLng(j.lat!, j.lng!),
                  width: 48,
                  height: 48,
                  alignment: Alignment.topCenter,
                  child: Semantics(
                    button: true,
                    label: 'Job: ${j.title}',
                    child: GestureDetector(
                      onTap: () => onOpen(j),
                      child: MapPin(size: 44, color: c.ink),
                    ),
                  ),
                ),
            ],
          ),
          osmAttribution(context),
        ],
      ),
    );
  }
}
