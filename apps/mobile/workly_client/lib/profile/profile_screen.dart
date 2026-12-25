import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

/// Name and contact, theme (System / Light / Dark), server address, sign out.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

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
          ValueListenableBuilder<User?>(
            valueListenable: app.me,
            builder: (_, me, _) => CraftCard(
              child: Row(
                children: [
                  InitialsTile(me?.displayName, size: 56),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(me?.displayName ?? '', style: t.titleMedium),
                        if (me?.phone != null) Text(me!.phone!, style: spec(size: 13).copyWith(color: c.mutedInk)),
                        if (me?.email != null) Text(me!.email!, style: t.bodySmall?.copyWith(color: c.mutedInk)),
                      ],
                    ),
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
                  onTap: () => app.api.signOut(),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
