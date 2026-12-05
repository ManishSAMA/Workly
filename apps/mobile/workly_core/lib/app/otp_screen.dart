import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../workly_core.dart';

/// Six boxes over one hidden field (so paste and SMS autofill work). In demo mode the server
/// echoes the code: a marigold-soft banner shows it, and a tap fills it in.
class OtpScreen extends StatefulWidget {
  const OtpScreen({super.key, required this.identifier, required this.email, required this.challenge});
  final String identifier;
  final bool email;
  final OtpChallenge challenge;

  @override
  State<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends State<OtpScreen> {
  final _code = TextEditingController();
  final _focus = FocusNode();
  late OtpChallenge _challenge = widget.challenge;
  bool _busy = false;
  String? _error;
  int _wait = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startTimer(_challenge.resendAfterSeconds);
    _code.addListener(() {
      setState(() {});
      if (_code.text.length == 6 && !_busy) _verify();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _code.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _startTimer(int seconds) {
    _timer?.cancel();
    setState(() => _wait = seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      setState(() => _wait = _wait > 0 ? _wait - 1 : 0);
      if (_wait == 0) t.cancel();
    });
  }

  Future<void> _verify() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final app = AppScope.of(context);
    try {
      final user = await app.api.verifyOtp(
        challengeId: _challenge.challengeId,
        code: _code.text,
        identifier: widget.identifier,
        email: widget.email,
      );
      app.me.value = null; // SessionGate loads the full /me
      if (!mounted) return;
      // Back to where sign-in started: the screen under a sign-in flow route, else the first screen.
      final nav = Navigator.of(context);
      var inFlow = false;
      nav.popUntil((r) {
        if (r.settings.name == signInFlowRoute) return inFlow = true;
        return r.isFirst;
      });
      if (inFlow) nav.pop(true);
      if (user.isDemand && user.displayName != null) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Welcome back, ${user.firstName}.')));
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _busy = false;
        _code.clear();
      });
      _focus.requestFocus();
    }
  }

  Future<void> _resend() async {
    try {
      final next = await AppScope.of(context).api.requestOtp(identifier: widget.identifier, email: widget.email);
      setState(() {
        _challenge = next;
        _error = null;
        _code.clear();
      });
      _startTimer(next.resendAfterSeconds);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final dev = _challenge.devCode;
    return Scaffold(
      appBar: AppBar(title: const Text('Enter the code')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text('We sent a 6-digit code to', style: t.bodyLarge?.copyWith(color: c.mutedInk)),
          Text(widget.email ? widget.identifier : '+91 ${widget.identifier}', style: t.titleMedium),
          const SizedBox(height: 20),
          if (dev != null) ...[
            Semantics(
              button: true,
              label: 'Demo code $dev. Tap to fill it in.',
              excludeSemantics: true,
              child: CraftCard(
                color: c.marigoldSoft,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                onTap: () => _code.text = dev,
                child: Row(
                  children: [
                    Icon(Icons.science_outlined, color: c.marigoldSoftFg),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text('Demo OTP: $dev', style: spec(size: 14).copyWith(color: c.marigoldSoftFg)),
                    ),
                    Text('Tap to fill', style: t.labelSmall?.copyWith(color: c.marigoldSoftFg)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),
          ],
          GestureDetector(
            onTap: () => _focus.requestFocus(),
            child: Stack(
              children: [
                // The real input: invisible, but it owns focus, paste and autofill.
                Opacity(
                  opacity: 0,
                  child: TextField(
                    controller: _code,
                    focusNode: _focus,
                    autofocus: true,
                    keyboardType: TextInputType.number,
                    autofillHints: const [AutofillHints.oneTimeCode],
                    maxLength: 6,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    enabled: !_busy,
                  ),
                ),
                Row(
                  children: [
                    for (var i = 0; i < 6; i++) ...[
                      if (i > 0) const SizedBox(width: 8),
                      Expanded(
                        child: _Box(char: i < _code.text.length ? _code.text[i] : '', active: i == _code.text.length),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: t.bodySmall?.copyWith(color: c.danger)),
          ],
          const SizedBox(height: 24),
          PrimaryButton('Verify', busy: _busy, onPressed: _code.text.length == 6 ? _verify : null),
          const SizedBox(height: 8),
          Center(
            child: TextButton(
              onPressed: _wait == 0 ? _resend : null,
              child: Text(_wait == 0 ? 'Send a new code' : 'New code in ${_wait}s'),
            ),
          ),
        ],
      ),
    );
  }
}

class _Box extends StatelessWidget {
  const _Box({required this.char, required this.active});
  final String char;
  final bool active;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return AspectRatio(
      aspectRatio: 0.85,
      child: Container(
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(WorklyShape.control),
          border: Border.all(
            color: active || char.isNotEmpty ? c.ink : c.border,
            width: active ? 2 : WorklyShape.border,
          ),
        ),
        child: Text(char, style: spec(size: 24).copyWith(color: c.ink)),
      ),
    );
  }
}
