import 'package:flutter/material.dart';

import '../workly_core.dart';

/// First sign-in: a name, the Terms, and the app's capability (DEMAND for the client app,
/// WORKER for the partner app). Skips what is already done.
class SetupScreen extends StatefulWidget {
  const SetupScreen({super.key, required this.user, required this.capability, this.popWhenDone = false});

  /// Pushed from a flow (not the app gate): pop with true when the account is ready.
  final bool popWhenDone;
  final User user;
  final String capability; // DEMAND or WORKER

  @override
  State<SetupScreen> createState() => _SetupScreenState();
}

class _SetupScreenState extends State<SetupScreen> {
  late final _name = TextEditingController(text: widget.user.displayName ?? '');
  late bool _terms = widget.user.pendingConsents.isEmpty;
  bool _busy = false;
  bool get _worker => widget.capability == 'WORKER';
  String? _nameError;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _continue() async {
    final name = _name.text.trim().replaceAll(RegExp(r'\s+'), ' ');
    final valid = name.length >= 2 && RegExp(r"^[\p{L}\p{M} .'-]+$", unicode: true).hasMatch(name);
    setState(() => _nameError = valid ? null : 'Use 2 to 60 letters. Spaces, dots and hyphens are allowed.');
    if (!valid || !_terms) return;
    setState(() => _busy = true);
    final app = AppScope.of(context);
    try {
      var user = widget.user;
      if (user.displayName != name) user = await app.api.setDisplayName(name, user.version ?? 1);
      if (user.pendingConsents.contains('TERMS_PRIVACY')) await app.api.acceptTerms();
      if (!user.capabilities.contains(widget.capability)) {
        await app.api.addCapability(widget.capability, displayName: name);
      }
      app.me.value = await app.api.me(); // the gate moves on, or the flow continues
      if (widget.popWhenDone && mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Your details'),
        actions: [TextButton(onPressed: () => AppScope.of(context).api.signOut(), child: const Text('Sign out'))],
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(_worker ? 'What is your name?' : 'What should workers call you?', style: t.headlineSmall),
          const SizedBox(height: 8),
          Text(
            _worker
                ? 'Clients see your name when you accept their job.'
                : 'Workers see your first name before they accept your job.',
            style: t.bodyMedium?.copyWith(color: c.mutedInk),
          ),
          const SizedBox(height: 20),
          TextField(
            controller: _name,
            textCapitalization: TextCapitalization.words,
            autofillHints: const [AutofillHints.name],
            maxLength: 60,
            decoration: InputDecoration(labelText: 'Your name', errorText: _nameError),
          ),
          const SizedBox(height: 8),
          if (widget.user.pendingConsents.isNotEmpty)
            CheckboxListTile(
              value: _terms,
              onChanged: (v) => setState(() => _terms = v ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
              title: const Text('I accept the Workly Terms and Privacy Policy.'),
              subtitle: Text(
                'Workly shares your name and phone only with the ${_worker ? 'client whose job you accept' : 'worker you hire'}.',
              ),
            ),
          const SizedBox(height: 20),
          PrimaryButton('Continue', busy: _busy, onPressed: _terms ? _continue : null),
        ],
      ),
    );
  }
}
