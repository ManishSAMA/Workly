import 'dart:async';

import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import '../jobs/create_job_screen.dart';
import '../jobs/open_job.dart';

const tradeIcons = <String, IconData>{
  'plumber': Icons.plumbing,
  'electrician': Icons.electrical_services,
  'carpenter': Icons.carpenter,
  'mason': Icons.foundation,
  'painter': Icons.format_paint,
  'helper': Icons.handyman,
};

/// Greeting, location tag, the live job (if any), and the six trades.
class ClientHomeScreen extends StatefulWidget {
  const ClientHomeScreen({super.key, required this.onSeeJobs});
  final VoidCallback onSeeJobs;

  @override
  State<ClientHomeScreen> createState() => _ClientHomeScreenState();
}

class _ClientHomeScreenState extends State<ClientHomeScreen> {
  List<ServiceFormConfig>? _forms;
  Job? _live;
  Object? _error;
  StreamSubscription<WsEvent>? _sub;
  ValueNotifier<User?>? _me;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final app = AppScope.of(context);
      if (app.locality.value == null) app.locate();
      _sub = app.ws.events.listen((_) => _loadLive());
      _me = app.me..addListener(_loadLive); // signed in or out: the live-job banner follows
      _load();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _me?.removeListener(_loadLive);
    super.dispose();
  }

  Future<void> _load() async {
    final app = AppScope.of(context);
    setState(() => _error = null);
    try {
      final forms = await app.serviceForms();
      if (mounted) setState(() => _forms = forms);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
    await _loadLive();
  }

  Future<void> _loadLive() async {
    final app = AppScope.of(context);
    final me = app.me.value;
    if (me == null || !me.isDemand) {
      if (mounted && _live != null) setState(() => _live = null);
      return;
    }
    try {
      final jobs = await app.api.myJobs();
      const live = {'OPEN', 'PARTIALLY_FILLED', 'FILLED'};
      if (mounted) setState(() => _live = jobs.where((j) => live.contains(j.status)).firstOrNull);
    } catch (_) {
      // the banner is optional; My Jobs shows the error
    }
  }

  Future<void> _open(ServiceFormConfig form) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => CreateJobScreen(form: form)));
    _loadLive();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          children: [
            Row(
              children: [
                Expanded(
                  child: ValueListenableBuilder<User?>(
                    valueListenable: app.me,
                    builder: (_, me, _) =>
                        Text(me?.displayName == null ? 'Namaste' : 'Namaste, ${me!.firstName}', style: t.headlineSmall),
                  ),
                ),
                ValueListenableBuilder<User?>(
                  valueListenable: app.me,
                  builder: (_, me, _) => me == null
                      ? const SizedBox.shrink()
                      : NotificationBell(onOpenAssignment: openAssignment, onOpenJob: openJobById),
                ),
              ],
            ),
            const SizedBox(height: 8),
            ValueListenableBuilder<Locality?>(
              valueListenable: app.locality,
              builder: (_, loc, _) => Align(
                alignment: Alignment.centerLeft,
                child: InkWell(
                  onTap: app.locate,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: SpecTag(loc == null ? 'Finding your area…' : loc.label, icon: Icons.place),
                  ),
                ),
              ),
            ),
            if (_live != null) ...[const SizedBox(height: 8), _LiveJobBanner(job: _live!, onChanged: _loadLive)],
            const SizedBox(height: 24),
            Text('What do you need fixed?', style: t.titleLarge),
            const SizedBox(height: 4),
            Text('A nearby worker can come within the hour.', style: t.bodyMedium?.copyWith(color: c.mutedInk)),
            const SizedBox(height: 16),
            if (_error != null)
              CraftCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load the services.'),
                    const SizedBox(height: 12),
                    SecondaryButton('Try again', onPressed: _load, expand: false),
                  ],
                ),
              )
            else if (_forms == null)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              )
            else
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1.15,
                children: [for (final f in _forms!) _TradeCard(form: f, onTap: () => _open(f))],
              ),
          ],
        ),
      ),
    );
  }
}

class _TradeCard extends StatelessWidget {
  const _TradeCard({required this.form, required this.onTap});
  final ServiceFormConfig form;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Semantics(
      button: true,
      label: 'Request a ${form.tradeLabel}',
      excludeSemantics: true,
      child: CraftCard(
        onTap: onTap,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: c.surface2,
                borderRadius: BorderRadius.circular(WorklyShape.control),
                border: Border.all(color: c.ink, width: WorklyShape.border),
              ),
              child: Icon(tradeIcons[form.tradeCode] ?? Icons.build, color: c.ink),
            ),
            const Spacer(),
            Text(form.tradeLabel, style: t.titleMedium),
            Text(
              form.issues.take(2).map((i) => i.label).join(', '),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: t.bodySmall?.copyWith(color: c.mutedInk),
            ),
          ],
        ),
      ),
    );
  }
}

class _LiveJobBanner extends StatelessWidget {
  const _LiveJobBanner({required this.job, required this.onChanged});
  final Job job;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return CraftCard(
      strong: true,
      onTap: () async {
        await openJob(context, job);
        onChanged();
      },
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                StatusBadge(job.status == 'FILLED' ? 'CONFIRMED' : job.status, instant: job.isInstant),
                const SizedBox(height: 8),
                Text(job.title, style: t.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                Text('Tap to track', style: t.bodySmall),
              ],
            ),
          ),
          const Icon(Icons.chevron_right),
        ],
      ),
    );
  }
}
