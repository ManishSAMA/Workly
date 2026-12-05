import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../models/models.dart';
import '../network/api_exception.dart';
import '../network/session_store.dart';
import '../network/workly_api.dart';
import '../network/ws_client.dart';
import '../widgets/osm_map.dart';

/// App-wide services and the few values several screens share.
class AppState {
  AppState({required this.api, required this.ws}) {
    store.signedIn.addListener(() {
      if (store.signedIn.value) return;
      ws.disconnect();
      me.value = null;
    });
  }

  final WorklyApi api;
  final WsClient ws;
  final me = ValueNotifier<User?>(null);
  final here = ValueNotifier<LatLng?>(null); // last known phone location
  final locality = ValueNotifier<Locality?>(null); // nearest seeded locality to [here]
  List<ServiceFormConfig>? forms;

  SessionStore get store => api.client.store;

  Future<List<ServiceFormConfig>> serviceForms() async => forms ??= await api.serviceForms();

  /// GPS fix -> nearest locality. Falls back to any locality so the map always has a centre.
  Future<void> locate() async {
    final point = await currentLocation();
    try {
      if (point != null) {
        here.value = point;
        locality.value = await api.nearestLocality(point.latitude, point.longitude);
      } else {
        locality.value ??= await api.firstLocality();
      }
    } on ApiException {
      // the home screen shows "Set location" instead
    }
  }
}

class AppScope extends InheritedWidget {
  const AppScope({super.key, required this.state, required super.child});
  final AppState state;

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.state;

  @override
  bool updateShouldNotify(AppScope old) => old.state != state;
}

/// Show an API failure in a snackbar with its friendly message.
void showError(BuildContext context, Object error) {
  final text = error is ApiException ? error.message : 'Something went wrong. Try again.';
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}
