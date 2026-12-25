import 'package:flutter/material.dart';

import '../workly_core.dart';

/// Loads `/me` after sign-in; on failure offers a retry and the server address.
class LoadAccountScreen extends StatefulWidget {
  const LoadAccountScreen({super.key});
  @override
  State<LoadAccountScreen> createState() => _LoadAccountScreenState();
}

class _LoadAccountScreenState extends State<LoadAccountScreen> {
  Object? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load()); // AppScope is not readable in initState
  }

  Future<void> _load() async {
    final app = AppScope.of(context);
    setState(() => _error = null);
    try {
      app.me.value = await app.api.me();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: _error == null
            ? const CircularProgressIndicator()
            : Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _error is ApiException ? (_error! as ApiException).message : 'Could not load your account.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    PrimaryButton('Try again', onPressed: _load, expand: false),
                    if (!SessionStore.isProduction)
                      TextButton(
                        onPressed: () => showServerUrlDialog(context, AppScope.of(context).api),
                        child: const Text('Server address'),
                      ),
                  ],
                ),
              ),
      ),
    );
  }
}
