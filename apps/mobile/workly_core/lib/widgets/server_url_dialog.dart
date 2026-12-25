import 'package:flutter/material.dart';

import '../network/session_store.dart';
import '../network/workly_api.dart';
import '../theme/tokens.dart';

/// Hidden demo setting (long-press the logo): point the app at the PC's API on the local Wi-Fi.
/// Does nothing in a production build.
Future<void> showServerUrlDialog(BuildContext context, WorklyApi api) async {
  if (SessionStore.isProduction) return;
  await showDialog<void>(
    context: context,
    builder: (_) => _ServerUrlDialog(api: api),
  );
}

/// Owns its text controller, so the controller lives exactly as long as the dialog's widgets
/// (disposing it from the caller while the dialog still animates out crashes the app).
class _ServerUrlDialog extends StatefulWidget {
  const _ServerUrlDialog({required this.api});
  final WorklyApi api;

  @override
  State<_ServerUrlDialog> createState() => _ServerUrlDialogState();
}

class _ServerUrlDialogState extends State<_ServerUrlDialog> {
  late final SessionStore _store = widget.api.client.store;
  late final _field = TextEditingController(text: _store.baseUrl);
  String? _result;
  bool _testing = false;

  @override
  void dispose() {
    _field.dispose();
    super.dispose();
  }

  Future<void> _saveAndTest() async {
    setState(() => _testing = true);
    await _store.setBaseUrl(_field.text);
    final ok = await widget.api.serverReachable();
    if (!mounted) return;
    setState(() {
      _testing = false;
      _result = ok ? 'Saved. The server answers.' : 'Saved, but the server does not answer.';
    });
  }

  Future<void> _reset() async {
    await _store.setBaseUrl(null);
    if (!mounted) return;
    setState(() {
      _field.text = _store.baseUrl;
      _result = 'Reset to the default.';
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return AlertDialog(
      title: const Text('Server address'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            controller: _field,
            keyboardType: TextInputType.url,
            autocorrect: false,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _saveAndTest(),
            decoration: const InputDecoration(labelText: 'API URL', hintText: 'http://192.168.1.20:8000/api/v1'),
          ),
          const SizedBox(height: 8),
          Text('Default: ${SessionStore.defaultBaseUrl}', style: t.bodySmall),
          if (_testing) ...[const SizedBox(height: 8), const LinearProgressIndicator()],
          if (_result != null) ...[
            const SizedBox(height: 8),
            Text(_result!, style: t.bodySmall?.copyWith(color: context.wc.ink)),
          ],
        ],
      ),
      actions: [
        TextButton(onPressed: _testing ? null : _reset, child: const Text('Reset')),
        TextButton(onPressed: _testing ? null : _saveAndTest, child: const Text('Save and test')),
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close')),
      ],
    );
  }
}
