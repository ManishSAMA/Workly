import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart' show ThemeMode;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Tokens in the Android keystore; the server URL and theme choice in plain preferences.
class SessionStore {
  SessionStore({FlutterSecureStorage? secure}) : _secure = secure ?? const FlutterSecureStorage();

  final FlutterSecureStorage _secure;
  late SharedPreferences _prefs;

  static const defaultBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:8000/api/v1', // the Android emulator's view of the PC
  );

  /// True for a build that talks to a real server (`--dart-define=API_BASE_URL=https://...`).
  /// Such a build always uses that server: the hidden server setting is for demos on local Wi-Fi.
  static final isProduction = defaultBaseUrl.startsWith('https://');

  String? accessToken;
  String? refreshToken;

  /// False when the session ends (sign out, or the server rejected the refresh token).
  final signedIn = ValueNotifier<bool>(false);
  final themeMode = ValueNotifier<ThemeMode>(ThemeMode.system);

  Future<void> load() async {
    _prefs = await SharedPreferences.getInstance();
    accessToken = await _secure.read(key: 'access_token');
    refreshToken = await _secure.read(key: 'refresh_token');
    themeMode.value = ThemeMode.values.byName(_prefs.getString('theme_mode') ?? 'system');
    signedIn.value = refreshToken != null;
  }

  String get baseUrl => isProduction ? defaultBaseUrl : _prefs.getString('server_url') ?? defaultBaseUrl;

  Future<void> setBaseUrl(String? url) async {
    final clean = url?.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean == null || clean.isEmpty) {
      await _prefs.remove('server_url');
    } else {
      await _prefs.setString('server_url', clean);
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeMode.value = mode;
    await _prefs.setString('theme_mode', mode.name);
  }

  Future<void> saveTokens({required String access, String? refresh}) async {
    accessToken = access;
    await _secure.write(key: 'access_token', value: access);
    if (refresh != null) {
      refreshToken = refresh;
      await _secure.write(key: 'refresh_token', value: refresh);
    }
    signedIn.value = refreshToken != null;
  }

  Future<void> clear() async {
    accessToken = null;
    refreshToken = null;
    await _secure.delete(key: 'access_token');
    await _secure.delete(key: 'refresh_token');
    signedIn.value = false;
  }
}
