import 'dart:async';

import 'package:dio/dio.dart';

import 'api_exception.dart';
import 'session_store.dart';

/// Dio with the Workly rules: `X-Client-Type: mobile`, bearer token, and one shared refresh when
/// the access token expires (401 AUTH_EXPIRED). Every failure surfaces as [ApiException].
class ApiClient {
  ApiClient(this.store, {Dio? dio}) : dio = dio ?? Dio() {
    this.dio.options
      ..connectTimeout = const Duration(seconds: 10)
      ..receiveTimeout = const Duration(seconds: 30)
      ..headers['X-Client-Type'] = 'mobile';
    this.dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  final SessionStore store;
  final Dio dio;
  Future<bool>? _refreshing; // single flight: every 401 waits for the same refresh

  static const _retried = 'workly_retried';
  static const _noAuth = 'workly_no_auth';

  void _onRequest(RequestOptions o, RequestInterceptorHandler h) {
    o.baseUrl = store.baseUrl;
    final token = store.accessToken;
    if (token != null && o.extra[_noAuth] != true) o.headers['Authorization'] = 'Bearer $token';
    h.next(o);
  }

  Future<void> _onError(DioException e, ErrorInterceptorHandler h) async {
    final o = e.requestOptions;
    final code = ApiException.fromDio(e).code;
    if (e.response?.statusCode != 401 || code != 'AUTH_EXPIRED' || o.extra[_retried] == true) {
      return h.next(e);
    }
    if (!await refreshSession()) return h.next(e);
    try {
      o.extra[_retried] = true;
      h.resolve(await dio.fetch<dynamic>(o));
    } on DioException catch (again) {
      h.next(again);
    }
  }

  /// Rotate the refresh token. Concurrent callers share one request. False means signed out.
  Future<bool> refreshSession() => _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<bool> _refresh() async {
    final token = store.refreshToken;
    if (token == null) return false;
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refresh_token': token},
        options: Options(extra: {_noAuth: true, _retried: true}),
      );
      final body = res.data!;
      // A replay inside the server's 10 s grace returns refresh_token: null; keep the old one.
      await store.saveTokens(access: body['access_token'] as String, refresh: body['refresh_token'] as String?);
      return true;
    } on DioException catch (e) {
      final err = ApiException.fromDio(e);
      if (err.code != ApiException.network) await store.clear(); // the server said no: session is over
      return false;
    }
  }

  Future<T> _call<T>(Future<Response<dynamic>> Function() send) async {
    try {
      return (await send()).data as T;
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<T> get<T>(String path, {Map<String, dynamic>? query}) =>
      _call(() => dio.get<dynamic>(path, queryParameters: query));

  Future<T> post<T>(String path, {Object? body, Map<String, String>? headers}) => _call(
    () => dio.post<dynamic>(
      path,
      data: body,
      options: Options(headers: headers),
    ),
  );

  Future<T> put<T>(String path, {Object? body}) => _call(() => dio.put<dynamic>(path, data: body));

  Future<T> patch<T>(String path, {Object? body}) => _call(() => dio.patch<dynamic>(path, data: body));
}
