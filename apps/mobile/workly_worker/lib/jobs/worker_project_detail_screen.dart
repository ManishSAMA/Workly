import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';
import '../home/worker_extras.dart';
import '../onboarding/worker_onboarding_screen.dart';

/// A project or regular job from the apply feed: details, then Apply with an optional note.
class WorkerProjectDetailScreen extends StatefulWidget {
  const WorkerProjectDetailScreen({super.key, required this.job});
  final Job job;

  @override
  State<WorkerProjectDetailScreen> createState() => _WorkerProjectDetailScreenState();
}

class _WorkerProjectDetailScreenState extends State<WorkerProjectDetailScreen> {
  final _note = TextEditingController();
  bool _busy = false;
  late String? _status = widget.job.myApplicationStatus;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _apply() async {
    final positionId = widget.job.positionId;
    if (positionId == null) return;
    setState(() => _busy = true);
    try {
      await AppScope.of(context).api.apply(positionId, message: _note.text);
      if (!mounted) return;
      setState(() => _status = 'SUBMITTED');
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Applied. The client sees your profile and can hire you.')));
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'PROFILE_NOT_PUBLISHED') {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => WorkerOnboardingScreen(initial: Partner.profile.value, editing: true),
          ),
        );
      } else if (e.code == 'ALREADY_APPLIED') {
        setState(() => _status = 'SUBMITTED');
      } else {
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final j = widget.job;
    final t = Theme.of(context).textTheme;
    final c = context.wc;
    final applied = _status != null;
    return Scaffold(
      appBar: AppBar(title: Text(j.demandType == 'PROJECT' ? 'Project' : 'Regular job')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              SpecTag(j.tradeLabel ?? j.tradeCode ?? ''),
              SpecTag('${rupees(j.payPaise)}${perUnit(j.payUnit)}'),
              if (j.distanceKm != null) SpecTag('${j.distanceKm!.toStringAsFixed(1)} km away'),
            ],
          ),
          const SizedBox(height: 10),
          Text(j.title, style: t.headlineSmall),
          const SizedBox(height: 4),
          Text(projectWhen(j), style: t.bodyMedium?.copyWith(color: c.mutedInk)),
          if (j.description != null && j.description!.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text('From the client', style: t.labelMedium?.copyWith(color: c.mutedInk)),
            const SizedBox(height: 4),
            Text(j.description!, style: t.bodyLarge),
          ],
          if (j.clientName != null && j.clientName!.isNotEmpty) ...[
            const SizedBox(height: 16),
            CraftCard(
              child: Row(
                children: [
                  InitialsTile(j.clientName, size: 44),
                  const SizedBox(width: 12),
                  Expanded(child: Text(j.clientName!, style: t.titleMedium)),
                ],
              ),
            ),
          ],
          if (j.lat != null) ...[
            const SizedBox(height: 16),
            Text('Area: ${j.localityName ?? ''}', style: t.titleMedium),
            const SizedBox(height: 8),
            OsmPinMap(point: LatLng(j.lat!, j.lng!), height: 160),
          ],
          if (!applied) ...[
            const SizedBox(height: 20),
            TextField(
              controller: _note,
              maxLength: 300,
              maxLines: 3,
              minLines: 1,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'A note to the client (optional)',
                hintText: 'I can start on that date. I have my own tools.',
              ),
            ),
          ],
        ],
      ),
      bottomNavigationBar: BottomActionBar(
        child: applied
            ? Row(
                children: [
                  Icon(Icons.check_circle, color: c.ink),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _status == 'SELECTED'
                          ? 'You are hired. Open My Work.'
                          : '${applicationLabel(_status!)}. The client decides.',
                      style: t.titleSmall,
                    ),
                  ),
                ],
              )
            : PrimaryButton('Apply', icon: Icons.send, busy: _busy, onPressed: _apply),
      ),
    );
  }
}
