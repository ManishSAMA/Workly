import 'dart:async';

import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import 'open_job.dart';

/// A project or regular job: workers apply, the client hires; or the client finds ranked workers
/// and sends an offer. Hired workers open their own tracker (start code, finish, rate).
class ProjectJobScreen extends StatefulWidget {
  const ProjectJobScreen({super.key, required this.jobId});
  final String jobId;

  @override
  State<ProjectJobScreen> createState() => _ProjectJobScreenState();
}

class _ProjectJobScreenState extends State<ProjectJobScreen> {
  Job? _job;
  List<JobApplication> _apps = const [];
  List<Assignment> _hired = const [];
  Set<String> _offered = const {};
  Object? _error;
  String? _busy; // id of the row being acted on
  StreamSubscription<WsEvent>? _sub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sub = AppScope.of(context).ws.events.listen((_) => _load());
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    try {
      final job = await api.job(widget.jobId);
      final apps = await api.applications(widget.jobId);
      final hired = (await api.assignments()).where((a) => a.jobId == widget.jobId).toList();
      final hiring = await api.client.get<Map<String, dynamic>>('/jobs/${widget.jobId}/dispatch');
      final offered = {
        for (final o in (hiring['offers'] as List? ?? const []))
          if ((o as Map)['status'] == 'SENT') '${o['worker_user_id']}',
      };
      if (!mounted) return;
      setState(() {
        _job = job;
        _apps = apps;
        _hired = hired;
        _offered = offered;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  bool get _open => const {'OPEN', 'PARTIALLY_FILLED'}.contains(_job?.status);

  Future<void> _hire(JobApplication app) async {
    setState(() => _busy = app.id);
    try {
      final id = await AppScope.of(context).api.selectApplication(app.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${app.name ?? 'The worker'} is hired.')));
      await _load();
      if (id != null && mounted) await openAssignment(context, id);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _findWorkers() async {
    final positionId = _job?.positionId;
    if (positionId == null) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _CandidatesSheet(positionId: positionId, offered: _offered),
    );
    _load();
  }

  Future<void> _cancelJob() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Close this job?'),
        content: const Text('Workers can no longer apply. Hired workers are told.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep it')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Close job')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      await AppScope.of(context).api.cancelJob(widget.jobId);
      await _load();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final job = _job;
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    return Scaffold(
      appBar: AppBar(
        title: Text(job?.isInstant == false && job?.demandType == 'EMPLOYMENT' ? 'Regular job' : 'Project'),
      ),
      body: job == null
          ? Center(
              child: _error == null
                  ? const CircularProgressIndicator()
                  : Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load this job.'),
            )
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      StatusBadge(job.status, instant: false),
                      SpecTag('${rupees(job.payPaise)}${perUnit(job.payUnit)}'),
                      SpecTag('${job.filledCount}/${job.openings} hired'),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(job.title, style: t.headlineSmall),
                  const SizedBox(height: 4),
                  Text(_when(job), style: t.bodyMedium?.copyWith(color: c.mutedInk)),
                  if (job.description != null && job.description!.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(job.description!, style: t.bodyLarge),
                  ],
                  const SizedBox(height: 24),
                  if (_hired.isNotEmpty) ...[
                    Text('Hired (${_hired.length})', style: t.titleMedium),
                    const SizedBox(height: 8),
                    for (final a in _hired)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: CraftCard(
                          padding: const EdgeInsets.all(12),
                          onTap: () async {
                            await openAssignment(context, a.id);
                            _load();
                          },
                          child: Row(
                            children: [
                              InitialsTile(a.workerName, size: 44),
                              const SizedBox(width: 12),
                              Expanded(child: Text(a.workerName ?? 'Worker', style: t.titleSmall)),
                              StatusBadge(a.status),
                              const Icon(Icons.chevron_right),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 16),
                  ],
                  Text('Applications (${_apps.length})', style: t.titleMedium),
                  const SizedBox(height: 8),
                  if (_apps.isEmpty)
                    CraftCard(
                      child: Text(
                        _open
                            ? 'Workers nearby can see your job now. Their applications show here. '
                                  'You can also find workers yourself.'
                            : 'No applications.',
                        style: t.bodyMedium,
                      ),
                    ),
                  for (final app in _apps)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: _ApplicationCard(
                        app: app,
                        busy: _busy == app.id,
                        canHire: _open && const {'SUBMITTED', 'SHORTLISTED'}.contains(app.status),
                        onHire: () => _hire(app),
                      ),
                    ),
                ],
              ),
            ),
      bottomNavigationBar: job == null || !_open
          ? null
          : BottomActionBar(
              child: Row(
                children: [
                  Expanded(
                    child: PrimaryButton('Find workers', icon: Icons.person_search, onPressed: _findWorkers),
                  ),
                  const SizedBox(width: 12),
                  SecondaryButton('Close', expand: false, onPressed: _cancelJob),
                ],
              ),
            ),
    );
  }

  static String _when(Job j) {
    final s = j.startAt;
    final start = s == null ? '' : 'From ${s.day}/${s.month}/${s.year}';
    return switch (j.demandType) {
      'PROJECT' => '$start${j.durationDays == null ? '' : ' · ${j.durationDays} days'}',
      _ => [
        switch (j.employmentType) {
          'PART_TIME' => 'Part-time',
          'CONTRACT' => 'Contract',
          _ => 'Full-time',
        },
        if (start.isNotEmpty) start,
      ].join(' · '),
    };
  }
}

class _ApplicationCard extends StatelessWidget {
  const _ApplicationCard({required this.app, required this.busy, required this.canHire, required this.onHire});
  final JobApplication app;
  final bool busy, canHire;
  final VoidCallback onHire;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    final statusText = switch (app.status) {
      'SELECTED' => 'Hired',
      'REJECTED' => 'Not selected',
      'WITHDRAWN' => 'Withdrawn',
      _ => null,
    };
    return CraftCard(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              InitialsTile(app.name, size: 44),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(app.name ?? 'Worker', style: t.titleSmall),
                    if (app.score != null)
                      Text('Match ${app.score!.round()}/100', style: spec(size: 12).copyWith(color: c.mutedInk)),
                  ],
                ),
              ),
              if (app.rating != null) RatingStars(value: app.rating!, size: 18, label: 'Rating'),
            ],
          ),
          if (app.message != null && app.message!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('"${app.message!}"', style: t.bodyMedium),
          ],
          const SizedBox(height: 10),
          if (canHire)
            PrimaryButton('Hire ${app.name?.split(' ').first ?? ''}'.trim(), busy: busy, onPressed: onHire)
          else if (statusText != null)
            SpecTag(statusText, tone: app.status == 'SELECTED' ? TagTone.ink : TagTone.neutral),
        ],
      ),
    );
  }
}

/// Ranked workers for the position, with plain reasons and "Send offer".
class _CandidatesSheet extends StatefulWidget {
  const _CandidatesSheet({required this.positionId, required this.offered});
  final String positionId;
  final Set<String> offered;

  @override
  State<_CandidatesSheet> createState() => _CandidatesSheetState();
}

class _CandidatesSheetState extends State<_CandidatesSheet> {
  List<Candidate>? _items;
  Object? _error;
  late final _offered = {...widget.offered};
  String? _sending;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        final items = await AppScope.of(context).api.candidates(widget.positionId);
        if (mounted) setState(() => _items = items);
      } catch (e) {
        if (mounted) setState(() => _error = e);
      }
    });
  }

  Future<void> _offer(Candidate cand) async {
    setState(() => _sending = cand.userId);
    try {
      await AppScope.of(context).api.sendOffer(widget.positionId, cand.userId);
      if (mounted) setState(() => _offered.add(cand.userId));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    final items = _items;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      maxChildSize: 0.95,
      builder: (_, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        children: [
          Text('Workers for this job', style: t.headlineSmall),
          const SizedBox(height: 4),
          Text('Best match first. Send an offer; the worker accepts or declines in their app.', style: t.bodyMedium),
          const SizedBox(height: 16),
          if (items == null && _error == null) const Center(child: CircularProgressIndicator()),
          if (_error != null)
            Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load workers.'),
          if (items != null && items.isEmpty) Text('No matching workers nearby yet.', style: t.bodyLarge),
          for (final cand in items ?? const <Candidate>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: CraftCard(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        InitialsTile(cand.name, size: 44),
                        const SizedBox(width: 12),
                        Expanded(child: Text(cand.name ?? 'Worker', style: t.titleSmall)),
                        if (cand.availableNow) const SpecTag('Available now', tone: TagTone.green),
                      ],
                    ),
                    const SizedBox(height: 8),
                    for (final r in cand.reasons.take(4))
                      Row(
                        children: [
                          Icon(Icons.check, size: 16, color: c.ink),
                          const SizedBox(width: 6),
                          Expanded(child: Text(r, style: t.bodySmall)),
                        ],
                      ),
                    const SizedBox(height: 10),
                    if (_offered.contains(cand.userId))
                      const SpecTag('Offer sent · waiting', tone: TagTone.ink)
                    else
                      SecondaryButton(
                        'Send offer',
                        icon: Icons.send,
                        busy: _sending == cand.userId,
                        onPressed: () => _offer(cand),
                      ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
