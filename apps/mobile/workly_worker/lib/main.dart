import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:workly_core/workly_core.dart';

import 'app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // One-hand phone app: portrait only (cards and bottom actions are laid out for it).
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  final store = SessionStore();
  await store.load();
  final api = WorklyApi(ApiClient(store));
  store.signedIn.addListener(() {
    if (store.signedIn.value) return;
    Partner.profile.value = null;
    Partner.onDuty.value = false;
    Partner.tab.value = 0;
  });
  runApp(
    WorklyWorkerApp(
      scope: AppState(api: api, ws: WsClient(api.client)),
    ),
  );
}
