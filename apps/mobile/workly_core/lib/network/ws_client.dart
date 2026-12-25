import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:web_socket_channel/web_socket_channel.dart';

import 'api_client.dart';

/// One server push: `{"event": "...", "data": {...}}`. `reconnected` is local: refetch screens.
class WsEvent {
  const WsEvent(this.event, this.data);
  final String event;
  final Map<String, dynamic> data;

  static const reconnected = 'reconnected';
}

/// The live channel to `/ws`. Reconnects with exponential backoff (1 s .. 30 s, jitter).
/// The server keeps sockets in memory and sends no history, so listeners refetch on [WsEvent.reconnected].
class WsClient {
  WsClient(this.api);

  final ApiClient api;
  final _events = StreamController<WsEvent>.broadcast();
  final _random = Random();
  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _sub;
  Timer? _retry;
  int _attempt = 0;
  bool _wanted = false;
  bool _everConnected = false;
  Map<String, dynamic>? _lastDuty; // re-sent after a reconnect (worker app)

  Stream<WsEvent> get events => _events.stream;

  Stream<WsEvent> on(Set<String> names) => events.where((e) => names.contains(e.event));

  void connect() {
    _wanted = true;
    if (_channel == null) _open();
  }

  void disconnect() {
    _wanted = false;
    _retry?.cancel();
    _sub?.cancel();
    _channel?.sink.close();
    _channel = null;
    _everConnected = false;
  }

  /// Send a client message (the worker's on-duty state). Kept and re-sent after reconnects.
  void send(Map<String, dynamic> message) {
    if (message['type'] == 'duty') _lastDuty = message;
    _channel?.sink.add(jsonEncode(message));
  }

  Uri _uri() {
    final base = Uri.parse(api.store.baseUrl);
    return base.replace(
      scheme: base.scheme == 'https' ? 'wss' : 'ws',
      path: '${base.path}/ws',
    );
  }

  Future<void> _open() async {
    if (!_wanted) return;
    if (api.store.accessToken == null) return;
    final channel = WebSocketChannel.connect(_uri());
    _channel = channel;
    // The token goes in the first message, never in the address: addresses end up in server logs.
    channel.sink.add(jsonEncode({'type': 'auth', 'token': api.store.accessToken}));
    try {
      await channel.ready;
    } catch (_) {
      _scheduleRetry();
      return;
    }
    if (_attempt > 0 || _everConnected) _events.add(const WsEvent(WsEvent.reconnected, {}));
    _attempt = 0;
    _everConnected = true;
    if (_lastDuty != null) channel.sink.add(jsonEncode(_lastDuty));
    _sub = channel.stream.listen(
      (raw) {
        try {
          final msg = jsonDecode(raw as String) as Map<String, dynamic>;
          _events.add(WsEvent('${msg['event']}', Map<String, dynamic>.from((msg['data'] as Map?) ?? const {})));
        } catch (_) {
          // ignore frames that are not our JSON envelope
        }
      },
      onDone: () async {
        if (channel.closeCode == 4401) await api.refreshSession(); // token expired: refresh, then retry
        _scheduleRetry();
      },
      onError: (_) => _scheduleRetry(),
      cancelOnError: true,
    );
  }

  void _scheduleRetry() {
    _sub?.cancel();
    _channel = null;
    if (!_wanted) return;
    final seconds = min(30, pow(2, _attempt).toInt());
    _attempt++;
    _retry?.cancel();
    _retry = Timer(Duration(milliseconds: seconds * 1000 + _random.nextInt(500)), _open);
  }

  void dispose() {
    disconnect();
    _events.close();
  }
}
