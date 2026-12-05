import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../workly_core.dart';
import 'otp_screen.dart';

/// Sign in with a phone number or an email address. Long-press the logo to set the server.
/// Route name of a sign-in started from inside the app ("sign in only when you post").
const signInFlowRoute = 'workly-sign-in';

/// Push the sign-in screens over the current screen. True when the user signed in.
Future<bool> showSignInFlow(BuildContext context, {required String headline, required String tagline}) async {
  final ok = await Navigator.of(context).push<bool>(
    MaterialPageRoute(
      settings: const RouteSettings(name: signInFlowRoute),
      builder: (_) => AuthScreen(headline: headline, tagline: tagline, closable: true),
    ),
  );
  return ok == true;
}

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.headline, required this.tagline, this.closable = false});

  /// Shown as a pushed flow: a close button returns without signing in.
  final bool closable;

  /// Display line (uppercase Archivo), e.g. "FIND WORK NEAR YOU TODAY".
  final String headline;
  final String tagline;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  bool _email = false;
  bool _busy = false;
  final _field = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _field.dispose();
    super.dispose();
  }

  String? _validate(String v) {
    final t = v.trim();
    if (_email) return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(t) ? null : 'Enter a valid email address.';
    final digits = t.replaceAll(RegExp(r'\D'), '');
    final local = digits.length == 12 && digits.startsWith('91') ? digits.substring(2) : digits;
    return RegExp(r'^[6-9]\d{9}$').hasMatch(local) ? null : 'Enter a 10-digit Indian mobile number.';
  }

  Future<void> _send() async {
    final error = _validate(_field.text);
    setState(() => _error = error);
    if (error != null) return;
    setState(() => _busy = true);
    final app = AppScope.of(context);
    final id = _field.text.trim();
    try {
      final challenge = await app.api.requestOtp(identifier: id, email: _email);
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => OtpScreen(identifier: id, email: _email, challenge: challenge),
        ),
      );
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
      appBar: widget.closable
          ? AppBar(
              leading: IconButton(
                tooltip: 'Close',
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.of(context).pop(false),
              ),
              shape: const Border(),
            )
          : null,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 32, 20, 24),
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: GestureDetector(
                onLongPress: () => showServerUrlDialog(context, AppScope.of(context).api),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: c.ink,
                        borderRadius: BorderRadius.circular(WorklyShape.control),
                        border: Border.all(color: c.ink, width: WorklyShape.border),
                      ),
                      child: Text('W', style: archivo(24, FontWeight.w900, width: 75).copyWith(color: c.onInk)),
                    ),
                    const SizedBox(width: 10),
                    Text('Workly', style: t.titleLarge),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 40),
            Text(widget.headline, style: t.displaySmall),
            const SizedBox(height: 12),
            Text(widget.tagline, style: t.bodyLarge?.copyWith(color: c.mutedInk)),
            const SizedBox(height: 32),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Phone'), icon: Icon(Icons.phone_android)),
                ButtonSegment(value: true, label: Text('Email'), icon: Icon(Icons.alternate_email)),
              ],
              selected: {_email},
              showSelectedIcon: false,
              style: SegmentedButton.styleFrom(
                minimumSize: const Size.fromHeight(WorklyShape.touch),
                selectedBackgroundColor: c.ink,
                selectedForegroundColor: c.onInk,
                side: BorderSide(color: c.ink, width: WorklyShape.border),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
              ),
              onSelectionChanged: (s) => setState(() {
                _email = s.first;
                _field.clear();
                _error = null;
              }),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _field,
              keyboardType: _email ? TextInputType.emailAddress : TextInputType.phone,
              autofillHints: [_email ? AutofillHints.email : AutofillHints.telephoneNumber],
              inputFormatters: _email ? null : [FilteringTextInputFormatter.allow(RegExp(r'[\d+ ]'))],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _send(),
              decoration: InputDecoration(
                labelText: _email ? 'Email address' : 'Mobile number',
                hintText: _email ? 'you@example.com' : '98765 43210',
                prefixText: _email ? null : '+91 ',
                errorText: _error,
              ),
            ),
            const SizedBox(height: 20),
            PrimaryButton('Send code', icon: Icons.arrow_forward, busy: _busy, onPressed: _send),
            const SizedBox(height: 16),
            Text('We send a 6-digit code. No password needed.', style: t.bodySmall?.copyWith(color: c.mutedInk)),
          ],
        ),
      ),
    );
  }
}
