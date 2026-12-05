import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import 'home/client_home_screen.dart';
import 'jobs/client_jobs_screen.dart';
import 'profile/profile_screen.dart';
import 'session.dart';

class WorklyClientApp extends StatelessWidget {
  const WorklyClientApp({super.key, required this.scope});
  final AppState scope;

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: scope,
      child: ValueListenableBuilder<ThemeMode>(
        valueListenable: scope.store.themeMode,
        builder: (_, mode, _) => MaterialApp(
          title: 'Workly',
          debugShowCheckedModeBanner: false,
          theme: WorklyTheme.light(),
          darkTheme: WorklyTheme.dark(),
          themeMode: mode,
          home: const ClientShell(),
        ),
      ),
    );
  }
}

/// Bottom tabs: Home, My Jobs, Profile. Home works without an account.
class ClientShell extends StatefulWidget {
  const ClientShell({super.key});
  @override
  State<ClientShell> createState() => _ClientShellState();
}

class _ClientShellState extends State<ClientShell> {
  int _tab = 0;
  final _jobsKey = GlobalKey<ClientJobsScreenState>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => restoreClientSession(AppScope.of(context)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _tab,
        children: [
          ClientHomeScreen(onSeeJobs: () => setState(() => _tab = 1)),
          SignedInOnly(
            title: 'My jobs',
            message: 'Sign in to see the jobs you posted and the workers you hired.',
            child: ClientJobsScreen(key: _jobsKey),
          ),
          const SignedInOnly(title: 'Profile', message: 'Sign in to see your profile.', child: ProfileScreen()),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            top: BorderSide(color: context.wc.border, width: WorklyShape.border),
          ),
        ),
        child: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) {
            setState(() => _tab = i);
            if (i == 1) _jobsKey.currentState?.reload();
          },
          destinations: const [
            NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
            NavigationDestination(
              icon: Icon(Icons.assignment_outlined),
              selectedIcon: Icon(Icons.assignment),
              label: 'My Jobs',
            ),
            NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
          ],
        ),
      ),
    );
  }
}
