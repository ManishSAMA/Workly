import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import 'open_job.dart';

/// Active and past jobs, with the before photo and one-tap Repost on finished jobs.
class ClientJobsScreen extends StatefulWidget {
  const ClientJobsScreen({super.key});
  @override
  State<ClientJobsScreen> createState() => ClientJobsScreenState();
}

class ClientJobsScreenState extends State<ClientJobsScreen> {
  List<Job>? _jobs;
  Map<String, String> _status = {}; // job id -> live assignment status (more precise than FILLED)
  Object? _error;
  String? _reposting;
  final _photos = <String, Future<String>>{}; // media id -> signed url, fetched once per screen

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => reload());
  }

  Future<void> reload() async {
    final api = AppScope.of(context).api;
    try {
      final jobs = await api.myJobs();
      final hires = await api.assignments();
      if (!mounted) return;
      setState(() {
        _jobs = jobs;
        _status = {
          for (final a in hires.reversed)
            if (a.status != 'CANCELLED') a.jobId: a.status,
        };
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _repost(Job job) async {
    setState(() => _reposting = job.id);
    try {
      final fresh = await AppScope.of(context).api.repostJob(job.id);
      if (!mounted) return;
      await openJob(context, fresh);
      reload();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'DAILY_JOB_LIMIT_REACHED') {
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Daily limit reached'),
            content: Text(e.message),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
          ),
        );
      } else {
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _reposting = null);
    }
  }

  Future<void> _open(Job job) async {
    await openJob(context, job);
    reload();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final jobs = _jobs;
    final active = jobs?.where((j) => j.isActive).toList() ?? [];
    final past = jobs?.where((j) => !j.isActive).toList() ?? [];
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          children: [
            Text('My jobs', style: t.headlineSmall),
            const SizedBox(height: 16),
            if (jobs == null && _error == null)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              ),
            if (_error != null)
              CraftCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load your jobs.'),
                    const SizedBox(height: 12),
                    SecondaryButton('Try again', onPressed: reload, expand: false),
                  ],
                ),
              ),
            if (jobs != null && jobs.isEmpty)
              CraftCard(child: Text('No jobs yet. Pick a service on Home to post your first job.', style: t.bodyLarge)),
            if (active.isNotEmpty) ...[
              Text('Active', style: t.titleMedium),
              const SizedBox(height: 8),
              for (final j in active) _row(j),
              const SizedBox(height: 16),
            ],
            if (past.isNotEmpty) ...[
              Text('Past', style: t.titleMedium),
              const SizedBox(height: 8),
              for (final j in past) _row(j),
            ],
          ],
        ),
      ),
    );
  }

  Widget _row(Job job) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final mediaId = job.beforePhotoMediaId;
    final shown = job.status == 'FILLED' ? (_status[job.id] ?? 'CONFIRMED') : job.status;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: CraftCard(
        padding: const EdgeInsets.all(12),
        onTap: () => _open(job),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(WorklyShape.control),
              child: SizedBox.square(
                dimension: 56,
                child: mediaId == null
                    ? ColoredBox(
                        color: c.surface2,
                        child: Icon(Icons.image_not_supported_outlined, color: c.mutedInk),
                      )
                    : FutureBuilder<String>(
                        future: _photos[mediaId] ??= AppScope.of(context).api.mediaUrl(mediaId),
                        builder: (_, snap) => snap.hasData
                            ? Image.network(
                                snap.data!,
                                fit: BoxFit.cover,
                                cacheWidth: 120,
                                errorBuilder: (_, _, _) => ColoredBox(color: c.surface2),
                              )
                            : ColoredBox(color: c.surface2),
                      ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StatusBadge(shown, instant: job.isInstant),
                  const SizedBox(height: 6),
                  Text(job.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleSmall),
                  if (job.createdAt != null)
                    Text(
                      '${job.createdAt!.day}/${job.createdAt!.month} · ${rupees(job.payPaise)}',
                      style: t.bodySmall?.copyWith(color: c.mutedInk),
                    ),
                ],
              ),
            ),
            if (job.canRepost)
              IconButton(
                tooltip: 'Repost this job',
                onPressed: _reposting == null ? () => _repost(job) : null,
                icon: _reposting == job.id
                    ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.replay),
              )
            else
              const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}
