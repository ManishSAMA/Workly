import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import 'home/worker_home_screen.dart';
import 'onboarding/worker_onboarding_screen.dart';
import 'profile/worker_profile_screen.dart';
import 'work/my_work_screen.dart';

/// Partner-app state that the shared AppState does not hold.
abstract final class Partner {
  /// The worker's own profile; null until loaded or before the first save.
  static final profile = ValueNotifier<WorkerProfile?>(null);

  /// Bottom tab: 0 Jobs, 1 My Work, 2 Profile ("Back to on duty" switches to 0).
  static final tab = ValueNotifier<int>(0);

  /// The on-duty switch, shared by the home screen and the profile screen.
  static final onDuty = ValueNotifier<bool>(false);
}

class WorklyWorkerApp extends StatelessWidget {
  const WorklyWorkerApp({super.key, required this.scope});
  final AppState scope;

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: scope,
      child: ValueListenableBuilder<ThemeMode>(
        valueListenable: scope.store.themeMode,
        builder: (_, mode, _) => MaterialApp(
          title: 'Workly Partner',
          debugShowCheckedModeBanner: false,
          theme: WorklyTheme.light(),
          darkTheme: WorklyTheme.dark(),
          themeMode: mode,
          home: const _SessionGate(),
        ),
      ),
    );
  }
}

/// Signed out -> sign-in. Then name, Terms and WORKER -> a published profile -> tabs.
class _SessionGate extends StatelessWidget {
  const _SessionGate();

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return ValueListenableBuilder<bool>(
      valueListenable: app.store.signedIn,
      builder: (_, signedIn, _) {
        if (!signedIn) {
          return const AuthScreen(
            headline: 'FIND WORK\nNEAR YOU TODAY',
            tagline: 'Go on duty, see jobs in your trade nearby, and get paid in cash or UPI.',
          );
        }
        return ValueListenableBuilder<User?>(
          valueListenable: app.me,
          builder: (_, me, _) {
            if (me == null) return const LoadAccountScreen();
            if (me.displayName == null || me.pendingConsents.isNotEmpty || !me.isWorker) {
              return SetupScreen(user: me, capability: 'WORKER');
            }
            return const _ProfileGate();
          },
        );
      },
    );
  }
}

/// A worker needs a published profile (trades, base, radius) before jobs can match them.
class _ProfileGate extends StatefulWidget {
  const _ProfileGate();
  @override
  State<_ProfileGate> createState() => _ProfileGateState();
}

class _ProfileGateState extends State<_ProfileGate> {
  bool _loaded = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final p = await AppScope.of(context).api.workerProfile();
      Partner.profile.value = p;
      Partner.onDuty.value = p?.availableNow ?? false;
      if (mounted) setState(() => _loaded = true);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return Scaffold(
        body: Center(
          child: _error == null
              ? const CircularProgressIndicator()
              : Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(_error is ApiException ? (_error! as ApiException).message : 'Could not load your profile.'),
                      const SizedBox(height: 12),
                      PrimaryButton('Try again', onPressed: _load, expand: false),
                    ],
                  ),
                ),
        ),
      );
    }
    return ValueListenableBuilder<WorkerProfile?>(
      valueListenable: Partner.profile,
      builder: (_, p, _) {
        if (p == null || !p.published) return WorkerOnboardingScreen(initial: p);
        AppScope.of(context).ws.connect();
        return const _WorkerShell();
      },
    );
  }
}

class _WorkerShell extends StatelessWidget {
  const _WorkerShell();

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: Partner.tab,
      builder: (_, tab, _) => Scaffold(
        body: IndexedStack(index: tab, children: const [WorkerHomeScreen(), MyWorkScreen(), WorkerProfileScreen()]),
        bottomNavigationBar: DecoratedBox(
          decoration: BoxDecoration(
            border: Border(
              top: BorderSide(color: context.wc.border, width: WorklyShape.border),
            ),
          ),
          child: NavigationBar(
            selectedIndex: tab,
            onDestinationSelected: (i) => Partner.tab.value = i,
            destinations: const [
              NavigationDestination(icon: Icon(Icons.work_outline), selectedIcon: Icon(Icons.work), label: 'Jobs'),
              NavigationDestination(
                icon: Icon(Icons.handyman_outlined),
                selectedIcon: Icon(Icons.handyman),
                label: 'My Work',
              ),
              NavigationDestination(
                icon: Icon(Icons.person_outline),
                selectedIcon: Icon(Icons.person),
                label: 'Profile',
              ),
            ],
          ),
        ),
      ),
    );
  }
}
