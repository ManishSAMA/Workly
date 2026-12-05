import 'dart:async';

import 'package:flutter/material.dart';

import '../workly_core.dart';

/// A bell with the unread count. Refreshes on live events and every 60 s.
class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key, this.onOpenAssignment, this.onOpenJob});

  /// Where a tap on a notification goes (each app knows its own screens).
  final void Function(BuildContext context, String assignmentId)? onOpenAssignment;
  final void Function(BuildContext context, String jobId)? onOpenJob;

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> {
  int _unread = 0;
  StreamSubscription<WsEvent>? _sub;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sub = AppScope.of(context).ws.events.listen((_) => _load());
      _poll = Timer.periodic(const Duration(seconds: 60), (_) => _load());
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final n = await AppScope.of(context).api.unreadCount();
      if (mounted) setState(() => _unread = n);
    } catch (_) {
      // the bell is optional
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return IconButton(
      tooltip: _unread == 0 ? 'Notifications' : 'Notifications, $_unread new',
      onPressed: () async {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => NotificationsScreen(onOpenAssignment: widget.onOpenAssignment, onOpenJob: widget.onOpenJob),
          ),
        );
        _load();
      },
      icon: Badge(
        isLabelVisible: _unread > 0,
        label: Text('$_unread'),
        backgroundColor: c.ink,
        textColor: c.onInk,
        child: const Icon(Icons.notifications_none),
      ),
    );
  }
}

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key, this.onOpenAssignment, this.onOpenJob});
  final void Function(BuildContext context, String assignmentId)? onOpenAssignment;
  final void Function(BuildContext context, String jobId)? onOpenJob;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<AppNotification>? _items;
  Object? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    try {
      final items = await api.notifications();
      if (!mounted) return;
      setState(() {
        _items = items;
        _error = null;
      });
      if (items.any((n) => n.unread)) await api.readAllNotifications();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  String _ago(DateTime? d) {
    if (d == null) return '';
    final m = DateTime.now().difference(d).inMinutes;
    if (m < 1) return 'now';
    if (m < 60) return '$m min';
    if (m < 60 * 24) return '${m ~/ 60} h';
    return '${d.day}/${d.month}';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final items = _items;
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (items == null && _error == null) const Center(child: CircularProgressIndicator()),
            if (_error != null)
              CraftCard(child: Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load.')),
            if (items != null && items.isEmpty)
              CraftCard(child: Text('Nothing yet. Updates about your jobs show here.', style: t.bodyLarge)),
            for (final n in items ?? const <AppNotification>[])
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: CraftCard(
                  padding: const EdgeInsets.all(14),
                  onTap: () {
                    final aid = n.data['assignment_id'] as String?;
                    final jid = n.data['job_id'] as String?;
                    if (aid != null && widget.onOpenAssignment != null) {
                      widget.onOpenAssignment!(context, aid);
                    } else if (jid != null && widget.onOpenJob != null) {
                      widget.onOpenJob!(context, jid);
                    }
                  },
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 6, right: 10),
                        child: Container(
                          width: 8,
                          height: 8,
                          decoration: BoxDecoration(
                            color: n.unread ? c.ink : Colors.transparent,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(n.title, style: t.titleSmall),
                            if (n.body != null && n.body!.isNotEmpty) Text(n.body!, style: t.bodyMedium),
                          ],
                        ),
                      ),
                      Text(_ago(n.createdAt), style: spec(size: 11).copyWith(color: c.mutedInk)),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
