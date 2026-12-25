import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

/// "Value before friction": clients browse without an account and sign in only when they act
/// (post a job, open My Jobs or Profile). True when the account is ready to hire.
Future<bool> ensureClientReady(BuildContext context, {String? reason}) async {
  final app = AppScope.of(context);
  if (!app.store.signedIn.value) {
    final ok = await showSignInFlow(
      context,
      headline: 'ONE LAST STEP',
      tagline: reason ?? 'Sign in with your phone or email. It takes 20 seconds, and no password is needed.',
    );
    if (!ok || !context.mounted) return false;
  }
  try {
    final me = app.me.value ?? await app.api.me();
    app.me.value = me;
    if (!_ready(me)) {
      if (!context.mounted) return false;
      final done = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => SetupScreen(user: me, capability: 'DEMAND', popWhenDone: true),
        ),
      );
      if (done != true) return false;
    }
    app.ws.connect();
    return true;
  } catch (e) {
    if (context.mounted) showError(context, e);
    return false;
  }
}

bool _ready(User me) => me.displayName != null && me.pendingConsents.isEmpty && me.isDemand;

/// On start: if a session exists, load the account in the background and go live.
Future<void> restoreClientSession(AppState app) async {
  if (!app.store.signedIn.value) return;
  try {
    final me = await app.api.me();
    app.me.value = me;
    if (_ready(me)) app.ws.connect();
  } catch (_) {
    // signed out by the server, or offline: the tabs show the sign-in card
  }
}

/// Shows [child] for a ready account, else a calm card that starts the sign-in.
class SignedInOnly extends StatelessWidget {
  const SignedInOnly({super.key, required this.title, required this.message, required this.child});
  final String title, message;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return ValueListenableBuilder<User?>(
      valueListenable: app.me,
      builder: (_, me, _) {
        if (me != null && _ready(me)) return child;
        final t = Theme.of(context).textTheme;
        return SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(title, style: t.headlineSmall),
              const SizedBox(height: 16),
              CraftCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(message, style: t.bodyLarge),
                    const SizedBox(height: 16),
                    PrimaryButton('Sign in', icon: Icons.login, onPressed: () => ensureClientReady(context)),
                  ],
                ),
              ),
              if (!SessionStore.isProduction) ...[
                const SizedBox(height: 12),
                Center(
                  child: TextButton(
                    onPressed: () => showServerUrlDialog(context, app.api),
                    child: const Text('Server address'),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}
