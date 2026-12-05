import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:workly_core/workly_core.dart';

/// No secure storage or preferences in unit tests: keep everything in memory.
class MemoryStore extends SessionStore {
  @override
  String get baseUrl => 'http://test/api/v1';

  @override
  Future<void> saveTokens({required String access, String? refresh}) async {
    accessToken = access;
    if (refresh != null) refreshToken = refresh;
  }

  @override
  Future<void> clear() async {
    accessToken = null;
    refreshToken = null;
  }
}

/// Answers like the API: /auth/refresh issues "fresh"; other paths need "Bearer fresh".
class FakeAdapter implements HttpClientAdapter {
  int refreshCalls = 0;

  ResponseBody _json(int status, Object body) => ResponseBody.fromString(
        jsonEncode(body),
        status,
        headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
      );

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? body, Future<void>? cancel) async {
    if (o.path.endsWith('/auth/refresh')) {
      refreshCalls++;
      await Future<void>.delayed(const Duration(milliseconds: 50));
      return _json(200, {'access_token': 'fresh', 'refresh_token': 'r2', 'expires_in': 900});
    }
    expect(o.headers['X-Client-Type'], 'mobile');
    if (o.headers['Authorization'] != 'Bearer fresh') {
      return _json(401, {'error': {'code': 'AUTH_EXPIRED', 'message': 'expired', 'fields': {}}});
    }
    return _json(200, {'ok': o.path});
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('three parallel 401 AUTH_EXPIRED share one refresh, then all retry', () async {
    final store = MemoryStore()
      ..accessToken = 'old'
      ..refreshToken = 'r1';
    final adapter = FakeAdapter();
    final client = ApiClient(store, dio: Dio()..httpClientAdapter = adapter);

    final results = await Future.wait([
      client.get<Map<String, dynamic>>('/a'),
      client.get<Map<String, dynamic>>('/b'),
      client.get<Map<String, dynamic>>('/c'),
    ]);

    expect(adapter.refreshCalls, 1);
    expect(results.map((r) => r['ok']), ['/a', '/b', '/c']);
    expect(store.refreshToken, 'r2');
  });

  test('server error codes map to friendly messages, unknown codes keep the server text', () {
    ApiException fromBody(Map<String, dynamic> err) => ApiException.fromDio(DioException(
          requestOptions: RequestOptions(),
          response: Response(requestOptions: RequestOptions(), statusCode: 429, data: {'error': err}),
        ));

    final limit = fromBody({'code': 'DAILY_JOB_LIMIT_REACHED', 'message': 'x', 'fields': {}});
    expect(limit.status, 429);
    expect(limit.message, contains('daily limit of 5 job posts'));

    final other = fromBody({'code': 'SOMETHING_NEW', 'message': 'Server words', 'fields': {}});
    expect(other.message, 'Server words');

    final offline = ApiException.fromDio(DioException(requestOptions: RequestOptions()));
    expect(offline.code, ApiException.network);
  });

  test('rupees uses Indian grouping', () {
    expect(rupees(80000), '₹800');
    expect(rupees(12345600), '₹1,23,456');
  });
}
