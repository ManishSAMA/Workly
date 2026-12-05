import 'package:dio/dio.dart';

/// One API failure, from the server envelope
/// `{"error": {"code", "message", "fields", "correlation_id"}}`, or from the network.
class ApiException implements Exception {
  ApiException({required this.code, required this.serverMessage, this.status, this.fields = const {}});

  final String code;
  final String serverMessage;
  final int? status;
  final Map<String, dynamic> fields;

  static const network = 'NETWORK';

  factory ApiException.fromDio(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      final err = data['error'] as Map;
      return ApiException(
        code: '${err['code'] ?? 'UNKNOWN'}',
        serverMessage: '${err['message'] ?? ''}',
        status: e.response?.statusCode,
        fields: Map<String, dynamic>.from((err['fields'] as Map?) ?? const {}),
      );
    }
    if (e.response == null) {
      return ApiException(code: network, serverMessage: e.message ?? '', status: null);
    }
    return ApiException(code: 'HTTP_${e.response!.statusCode}', serverMessage: '', status: e.response!.statusCode);
  }

  /// A sentence a person can act on. Known codes get our own words; others the server's message.
  String get message => messages[code] ?? (serverMessage.isNotEmpty ? serverMessage : messages['UNKNOWN']!);

  static const messages = <String, String>{
    network: 'No connection to the Workly server. Check your Wi-Fi and the server address, then try again.',
    'DAILY_JOB_LIMIT_REACHED': 'You have reached the daily limit of 5 job posts. Please try again tomorrow.',
    'INVALID_START_CODE': 'That start code is wrong. Ask the client to show the code or QR again.',
    'POSITION_ALREADY_FILLED': 'Another worker took this job first.',
    'OTP_INVALID': 'That code is wrong or has expired. Check it, or ask for a new code.',
    'RATE_LIMITED': 'Too many tries. Wait a minute, then try again.',
    'PROFILE_INCOMPLETE': 'Add your name first.',
    'INVALID_STATE': 'This job has changed. Pull down to refresh.',
    'ALREADY_REVIEWED': 'You already rated this job.',
    'REVIEW_WINDOW_CLOSED': 'The 7 days to rate this job are over.',
    'UNSUPPORTED_MEDIA_TYPE': 'Use a JPG, PNG or WebP photo.',
    'PAYLOAD_TOO_LARGE': 'That photo is too large. Use a photo under 5 MB.',
    'VALIDATION_FAILED': 'Some details are missing or wrong. Check the form.',
    'PAYMENT_CONFIRMATION_REQUIRED': 'Confirm that the client paid you before you finish the job.',
    'PROFILE_NOT_PUBLISHED': 'Publish your worker profile first.',
    'ACCOUNT_SUSPENDED': 'This account is suspended. Contact Workly support.',
    'SESSION_EXPIRED': 'You were signed out. Sign in again.',
    'SESSION_REVOKED': 'You were signed out. Sign in again.',
    'FORBIDDEN': 'You cannot do this with this account.',
    'NOT_FOUND': 'This item no longer exists.',
    'UNKNOWN': 'Something went wrong. Try again.',
  };

  @override
  String toString() => 'ApiException($code, $status): $message';
}
