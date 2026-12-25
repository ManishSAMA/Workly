import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';
import '../onboarding/worker_onboarding_screen.dart';

/// Summary, edit profile, theme, server address, sign out.
class WorkerProfileScreen extends StatelessWidget {
  const WorkerProfileScreen({super.key});

  Future<void> _signOut(BuildContext context) async {
    final app = AppScope.of(context);
    if (Partner.onDuty.value) {
      try {
        await app.api.setAvailable(false); // do not stay "available" for offers after sign-out
      } catch (_) {
        // sign out anyway
      }
    }
    await app.api.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        children: [
          Text('Profile', style: t.headlineSmall),
          const SizedBox(height: 16),
          ValueListenableBuilder<WorkerProfile?>(
            valueListenable: Partner.profile,
            builder: (_, p, _) => CraftCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      InitialsTile(p?.displayName, size: 56),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(p?.displayName ?? '', style: t.titleMedium),
                            Text(
                              app.me.value?.phone ?? app.me.value?.email ?? '',
                              style: t.bodySmall?.copyWith(color: c.mutedInk),
                            ),
                          ],
                        ),
                      ),
                      if (p?.rating != null) RatingStars(value: p!.rating!, size: 20, label: 'Your rating'),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final tr in p?.trades ?? const <WorkerTrade>[])
                        SpecTag(
                          '${tr.label} · ${tr.experienceYears} yrs',
                          tone: tr.isPrimary ? TagTone.ink : TagTone.neutral,
                        ),
                      if (p != null) SpecTag('${p.radiusKm.round()} km radius', icon: Icons.radar),
                      if (p != null) SpecTag('${p.completed} jobs done'),
                    ],
                  ),
                  const SizedBox(height: 14),
                  SecondaryButton(
                    'Edit profile',
                    icon: Icons.edit_outlined,
                    onPressed: () => Navigator.of(
                      context,
                    ).push(MaterialPageRoute<void>(builder: (_) => WorkerOnboardingScreen(initial: p, editing: true))),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          Text('Appearance', style: t.titleMedium),
          const SizedBox(height: 8),
          ValueListenableBuilder<ThemeMode>(
            valueListenable: app.store.themeMode,
            builder: (_, mode, _) => SegmentedButton<ThemeMode>(
              segments: const [
                ButtonSegment(value: ThemeMode.system, label: Text('System')),
                ButtonSegment(value: ThemeMode.light, label: Text('Light')),
                ButtonSegment(value: ThemeMode.dark, label: Text('Dark')),
              ],
              selected: {mode},
              showSelectedIcon: false,
              style: SegmentedButton.styleFrom(
                minimumSize: const Size.fromHeight(WorklyShape.touch),
                selectedBackgroundColor: c.ink,
                selectedForegroundColor: c.onInk,
                side: BorderSide(color: c.ink, width: WorklyShape.border),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
              ),
              onSelectionChanged: (s) => app.store.setThemeMode(s.first),
            ),
          ),
          const SizedBox(height: 24),
          CraftCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                if (!SessionStore.isProduction) ...[
                  ListTile(
                    minTileHeight: WorklyShape.touch,
                    leading: const Icon(Icons.dns_outlined),
                    title: const Text('Server address'),
                    subtitle: Text(app.store.baseUrl, maxLines: 1, overflow: TextOverflow.ellipsis),
                    onTap: () => showServerUrlDialog(context, app.api),
                  ),
                  const Divider(),
                ],
                ListTile(
                  minTileHeight: WorklyShape.touch,
                  leading: Icon(Icons.logout, color: c.danger),
                  title: Text('Sign out', style: TextStyle(color: c.danger)),
                  onTap: () => _signOut(context),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
