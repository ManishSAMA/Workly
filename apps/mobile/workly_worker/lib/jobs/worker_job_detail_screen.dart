import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';
import '../home/worker_home_screen.dart';
import '../onboarding/worker_onboarding_screen.dart';
import '../work/worker_assignment_screen.dart';

/// Everything about one nearby job before accepting it. The pin is approximate (~500 m):
/// the exact address comes only after the worker is hired. Pops `true` when the job is gone.
class WorkerJobDetailScreen extends StatefulWidget {
  const WorkerJobDetailScreen({super.key, required this.job, required this.labels});
  final Job job;
  final FormLabels labels;

  @override
  State<WorkerJobDetailScreen> createState() => _WorkerJobDetailScreenState();
}

class _WorkerJobDetailScreenState extends State<WorkerJobDetailScreen> {
  bool _accepting = false;

  static const _taken = {'POSITION_ALREADY_FILLED', 'NOT_FOUND', 'INVALID_STATE'};

  Future<void> _accept() async {
    setState(() => _accepting = true);
    final app = AppScope.of(context);
    try {
      final assignmentId = await app.api.acceptJob(widget.job.id);
      if (!mounted) return;
      await Navigator.of(context)
          .pushReplacement(MaterialPageRoute<void>(builder: (_) => WorkerAssignmentScreen(assignmentId: assignmentId)));
    } on ApiException catch (e) {
      if (!mounted) return;
      if (_taken.contains(e.code)) {
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Job taken'),
            content: const Text('Another worker just accepted this job. More jobs will come.'),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
          ),
        );
        if (mounted) Navigator.of(context).pop(true);
      } else if (e.code == 'PROFILE_NOT_PUBLISHED') {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => WorkerOnboardingScreen(initial: Partner.profile.value, editing: true),
          ),
        );
      } else {
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _accepting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final job = widget.job;
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final issue = widget.labels.issue(job.tradeCode, job.issueCategory);
    return Scaffold(
      appBar: AppBar(title: Text(job.raw['trade_label'] as String? ?? 'Job')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              const SpecTag('Instant', tone: TagTone.marigold, icon: Icons.bolt),
              if (job.distanceKm != null) SpecTag('${job.distanceKm!.toStringAsFixed(1)} km away'),
              if (job.arriveWithinMin != null) SpecTag('Arrive in ${job.arriveWithinMin} min'),
              SpecTag('${rupees(job.payPaise)}${job.payNegotiable ? ' · negotiable' : ''}'),
            ],
          ),
          const SizedBox(height: 10),
          Text(issue.isEmpty ? job.title : issue, style: t.headlineSmall),
          if (job.beforePhotoUrl != null && job.beforePhotoUrl!.isNotEmpty) ...[
            const SizedBox(height: 16),
            ClipRRect(
              borderRadius: BorderRadius.circular(WorklyShape.card),
              child: AspectRatio(
                aspectRatio: 4 / 3,
                child: Image.network(
                  job.beforePhotoUrl!,
                  fit: BoxFit.cover,
                  semanticLabel: 'Photo of the problem',
                  errorBuilder: (_, _, _) => Container(
                    color: c.surface2,
                    alignment: Alignment.center,
                    child: const Text('Photo not available'),
                  ),
                ),
              ),
            ),
          ],
          if (job.description != null && job.description!.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text('From the client', style: t.labelMedium?.copyWith(color: c.mutedInk)),
            const SizedBox(height: 4),
            Text(job.description!, style: t.bodyLarge),
          ],
          if (job.checklist.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text('Details', style: t.titleMedium),
            const SizedBox(height: 8),
            for (final code in job.checklist)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    const Icon(Icons.check, size: 18),
                    const SizedBox(width: 8),
                    Expanded(child: Text(widget.labels.check(job.tradeCode, code), style: t.bodyLarge)),
                  ],
                ),
              ),
          ],
          const SizedBox(height: 16),
          CraftCard(
            child: Row(
              children: [
                InitialsTile(job.clientName, size: 44),
                const SizedBox(width: 12),
                Expanded(child: Text(job.clientName ?? 'Client', style: t.titleMedium)),
                if (job.clientRating != null) RatingStars(value: job.clientRating!, size: 20, label: 'Client rating'),
              ],
            ),
          ),
          if (job.lat != null) ...[
            const SizedBox(height: 16),
            Text('Area: ${job.localityName ?? ''}', style: t.titleMedium),
            const SizedBox(height: 4),
            Text(
              'The pin shows the area. You get the exact address when you accept.',
              style: t.bodySmall?.copyWith(color: c.mutedInk),
            ),
            const SizedBox(height: 8),
            OsmPinMap(point: LatLng(job.lat!, job.lng!)),
          ],
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
          decoration: BoxDecoration(
            color: c.page,
            border: Border(
              top: BorderSide(color: c.border, width: WorklyShape.border),
            ),
          ),
          child: AccentButton('Accept job', icon: Icons.bolt, busy: _accepting, onPressed: _accept),
        ),
      ),
    );
  }
}
