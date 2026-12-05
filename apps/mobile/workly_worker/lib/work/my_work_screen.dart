import 'dart:async';

import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import 'worker_assignment_screen.dart';

/// The worker's jobs: active (to do now) and past.
class MyWorkScreen extends StatefulWidget {
  const MyWorkScreen({super.key});
  @override
  State<MyWorkScreen> createState() => _MyWorkScreenState();
}

class _MyWorkScreenState extends State<MyWorkScreen> {
  List<Assignment>? _items;
  Object? _error;
  StreamSubscription<WsEvent>? _sub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sub = AppScope.of(context).ws.events.where((e) => e.event.startsWith('assignment.')).listen((_) => _load());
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
      final all = await AppScope.of(context).api.assignments();
      if (mounted) {
        setState(() {
          _items = all.where((a) => a.myRole == 'WORKER').toList();
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _open(Assignment a) async {
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => WorkerAssignmentScreen(assignmentId: a.id)));
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final items = _items;
    final active = items?.where((a) => a.isLive).toList() ?? [];
    final past = items?.where((a) => !a.isLive).toList() ?? [];
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          children: [
            Text('My work', style: t.headlineSmall),
            const SizedBox(height: 16),
            if (items == null && _error == null)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              ),
            if (_error != null)
              CraftCard(
                child: Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load your work.'),
              ),
            if (items != null && items.isEmpty)
              CraftCard(child: Text('No jobs yet. Go on duty and accept a job near you.', style: t.bodyLarge)),
            if (active.isNotEmpty) ...[
              Text('Active', style: t.titleMedium),
              const SizedBox(height: 8),
              for (final a in active) _row(a),
              const SizedBox(height: 16),
            ],
            if (past.isNotEmpty) ...[
              Text('Past', style: t.titleMedium),
              const SizedBox(height: 8),
              for (final a in past) _row(a),
            ],
          ],
        ),
      ),
    );
  }

  Widget _row(Assignment a) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final when = a.completedAt ?? a.createdAt;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: CraftCard(
        padding: const EdgeInsets.all(14),
        onTap: () => _open(a),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StatusBadge(a.status, forWorker: true),
                  const SizedBox(height: 6),
                  Text(a.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleSmall),
                  Text(
                    [
                      a.hirerName,
                      a.localityName,
                      if (when != null) '${when.day}/${when.month}',
                      rupees(a.payPaise),
                    ].whereType<String>().join(' · '),
                    style: t.bodySmall?.copyWith(color: c.mutedInk),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}
