import 'dart:async';

import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import '../jobs/worker_project_detail_screen.dart';
import '../work/worker_assignment_screen.dart';

Future<void> openWorkerAssignment(BuildContext context, String assignmentId) =>
    Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => WorkerAssignmentScreen(assignmentId: assignmentId)));

/// A live job the worker must go back to (opening the app mid-job lands here), and today's
/// completed jobs (a small sign of progress).
class ActiveWorkBanner extends StatefulWidget {
  const ActiveWorkBanner({super.key});
  @override
  State<ActiveWorkBanner> createState() => _ActiveWorkBannerState();
}

class _ActiveWorkBannerState extends State<ActiveWorkBanner> {
  Assignment? _live;
  int _doneToday = 0;
  StreamSubscription<WsEvent>? _sub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sub = AppScope.of(context).ws.events.listen((e) {
        if (e.event.startsWith('assignment.') || e.event == WsEvent.reconnected) _load();
      });
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final mine = (await AppScope.of(context).api.assignments()).where((a) => a.myRole == 'WORKER').toList();
      final now = DateTime.now();
      if (!mounted) return;
      setState(() {
        _live = mine.where((a) => a.isLive).firstOrNull;
        _doneToday = mine.where((a) {
          final d = a.completedAt;
          return a.status == 'COMPLETED' && d != null && d.year == now.year && d.month == now.month && d.day == now.day;
        }).length;
      });
    } catch (_) {
      // optional
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final live = _live;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (_doneToday > 0)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: SpecTag('Today: $_doneToday job${_doneToday == 1 ? '' : 's'} done', icon: Icons.task_alt),
          ),
        if (live != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: CraftCard(
              strong: true,
              onTap: () async {
                await openWorkerAssignment(context, live.id);
                _load();
              },
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        StatusBadge(live.status, forWorker: true),
                        const SizedBox(height: 6),
                        Text(live.title, style: t.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                        Text('Your current job · tap to open', style: t.bodySmall),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// Offers for this worker (instant dispatch, or a client picked them), with a live countdown.
class OffersStrip extends StatefulWidget {
  const OffersStrip({super.key});
  @override
  State<OffersStrip> createState() => _OffersStripState();
}

class _OffersStripState extends State<OffersStrip> {
  List<Offer> _offers = const [];
  String? _busy;
  StreamSubscription<WsEvent>? _sub;
  Timer? _tick;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sub = AppScope.of(context).ws.events.listen((e) {
        if (e.event.startsWith('job.') || e.event == WsEvent.reconnected) _load();
      });
      _tick = Timer.periodic(const Duration(seconds: 1), (_) {
        if (_offers.isNotEmpty && mounted) setState(() {});
      });
      _poll = Timer.periodic(const Duration(seconds: 30), (_) => _load());
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _tick?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final offers = await AppScope.of(context).api.offers();
      if (mounted) setState(() => _offers = offers.where((o) => o.isOpen).toList());
    } catch (_) {
      // optional
    }
  }

  Future<void> _respond(Offer o, bool accept) async {
    setState(() => _busy = o.id);
    final api = AppScope.of(context).api;
    try {
      if (accept) {
        final id = await api.acceptOffer(o.id);
        if (id != null && mounted) await openWorkerAssignment(context, id);
      } else {
        await api.declineOffer(o.id);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      final taken = const {
        'POSITION_ALREADY_FILLED',
        'OFFER_FILLED',
        'OFFER_NOT_OPEN',
        'INVALID_STATE',
      }.contains(e.code);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(taken ? 'This offer is no longer open. Another worker took it.' : e.message)),
      );
    } finally {
      if (mounted) setState(() => _busy = null);
      _load();
    }
  }

  String _left(DateTime? until) {
    if (until == null) return '';
    final d = until.difference(DateTime.now());
    if (d.isNegative) return 'expired';
    if (d.inMinutes >= 60) return '${d.inHours} h left';
    return '${d.inMinutes.toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')} left';
  }

  @override
  Widget build(BuildContext context) {
    if (_offers.isEmpty) return const SizedBox.shrink();
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Offers for you', style: t.titleLarge),
        const SizedBox(height: 8),
        for (final o in _offers)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: CraftCard(
              strong: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      if (o.demandType == 'INSTANT') const SpecTag('Instant', tone: TagTone.marigold, icon: Icons.bolt),
                      SpecTag('${rupees(o.payPaise)}${perUnit(o.payUnit)}'),
                      if (o.distanceKm != null) SpecTag('${o.distanceKm!.toStringAsFixed(1)} km'),
                      SpecTag(_left(o.expiresAt), icon: Icons.timer_outlined),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(o.title, style: t.titleMedium),
                  Text([o.hirerName, o.localityName].whereType<String>().join(' · '), style: t.bodySmall),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: o.demandType == 'INSTANT'
                            ? AccentButton('Accept', busy: _busy == o.id, onPressed: () => _respond(o, true))
                            : PrimaryButton('Accept', busy: _busy == o.id, onPressed: () => _respond(o, true)),
                      ),
                      const SizedBox(width: 12),
                      SecondaryButton(
                        'Decline',
                        expand: false,
                        onPressed: _busy == null ? () => _respond(o, false) : null,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 8),
      ],
    );
  }
}

/// PROJECT and regular jobs in the worker's trades nearby. Workers apply; the client picks.
class ProjectFeed extends StatefulWidget {
  const ProjectFeed({super.key});
  @override
  State<ProjectFeed> createState() => ProjectFeedState();
}

class ProjectFeedState extends State<ProjectFeed> {
  List<Job>? _jobs;
  Object? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => reload());
  }

  Future<void> reload() async {
    try {
      final jobs = await AppScope.of(context).api.projectFeed();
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

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    final jobs = _jobs;
    if (_error != null) {
      return CraftCard(
        child: Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load jobs.'),
      );
    }
    if (jobs == null) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (jobs.isEmpty) {
      return CraftCard(
        child: Text(
          'No projects or regular jobs in your trades nearby right now. They stay open for days, so check again later.',
          style: t.bodyLarge,
        ),
      );
    }
    return Column(
      children: [
        for (final j in jobs)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: CraftCard(
              onTap: () async {
                await Navigator.of(context)
                    .push(MaterialPageRoute<void>(builder: (_) => WorkerProjectDetailScreen(job: j)));
                reload();
              },
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      SpecTag(j.demandType == 'PROJECT' ? 'Project' : 'Regular job', tone: TagTone.ink),
                      SpecTag(j.tradeLabel ?? j.tradeCode ?? ''),
                      SpecTag('${rupees(j.payPaise)}${perUnit(j.payUnit)}'),
                      if (j.distanceKm != null) SpecTag('${j.distanceKm!.toStringAsFixed(1)} km away'),
                      if (j.myApplicationStatus != null) SpecTag(applicationLabel(j.myApplicationStatus!)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(j.title, style: t.titleMedium),
                  Text(projectWhen(j), style: t.bodySmall?.copyWith(color: c.mutedInk)),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

String applicationLabel(String status) => switch (status) {
  'SUBMITTED' || 'SHORTLISTED' => 'Applied',
  'SELECTED' => 'Hired',
  'REJECTED' => 'Not selected',
  'WITHDRAWN' => 'Withdrawn',
  _ => status,
};

String projectWhen(Job j) {
  final s = j.startAt;
  final start = s == null ? '' : 'From ${s.day}/${s.month}';
  final parts = <String>[
    if (start.isNotEmpty) start,
    if (j.durationDays != null) '${j.durationDays} days',
    if (j.employmentType != null)
      switch (j.employmentType) {
        'PART_TIME' => 'Part-time',
        'CONTRACT' => 'Contract',
        _ => 'Full-time',
      },
    if (j.openings > 1) '${j.openings - j.filledCount} of ${j.openings} places open',
    if (j.localityName != null) j.localityName!,
  ];
  return parts.join(' · ');
}
