import 'dart:math';

import 'package:dio/dio.dart';

import '../models/models.dart';
import 'api_client.dart';
import 'api_exception.dart';

/// Result of `POST /auth/otp/request`.
class OtpChallenge {
  OtpChallenge(this.challengeId, this.resendAfterSeconds, this.devCode);
  final String challengeId;
  final int resendAfterSeconds;
  final String? devCode; // only when the server runs with OTP_MOCK_ECHO=true
}

/// Every endpoint the two apps call, with the exact shapes of apps/api. Throws ApiException.
class WorklyApi {
  WorklyApi(this.client);

  final ApiClient client;
  static final _rand = Random.secure();

  static String idempotencyKey() => List.generate(24, (_) => _rand.nextInt(16).toRadixString(16)).join();

  // ---------------------------------------------------------------- auth
  Future<OtpChallenge> requestOtp({required String identifier, required bool email}) async {
    final j = await client.post<Map<String, dynamic>>(
      '/auth/otp/request',
      body: {'identifier': identifier, 'channel': email ? 'EMAIL' : 'PHONE'},
    );
    return OtpChallenge('${j['challenge_id']}', j['resend_after_seconds'] as int? ?? 30, j['dev_code'] as String?);
  }

  /// Verifies the code and stores both tokens. Returns the signed-in user.
  Future<User> verifyOtp({
    required String challengeId,
    required String code,
    required String identifier,
    required bool email,
  }) async {
    final j = await client.post<Map<String, dynamic>>(
      '/auth/otp/verify',
      body: {
        'challenge_id': challengeId,
        'code': code,
        email ? 'email' : 'phone': identifier,
        'device_label': 'Android app',
      },
    );
    await client.store.saveTokens(access: j['access_token'] as String, refresh: j['refresh_token'] as String?);
    return User.fromJson(Map<String, dynamic>.from(j['user'] as Map));
  }

  Future<void> signOut() async {
    final token = client.store.refreshToken;
    try {
      if (token != null) await client.post<void>('/auth/sign-out', body: {'refresh_token': token});
    } finally {
      await client.store.clear();
    }
  }

  // ---------------------------------------------------------------- me
  Future<User> me() async => User.fromJson(await client.get<Map<String, dynamic>>('/me'));

  Future<User> setDisplayName(String name, int version) async => User.fromJson(
    await client.patch<Map<String, dynamic>>('/me', body: {'expected_version': version, 'display_name': name}),
  );

  Future<void> acceptTerms() => client.post<dynamic>('/privacy/consents', body: {'purpose': 'TERMS_PRIVACY'});

  /// Adds DEMAND or WORKER. The response carries a new access token with the capability in it.
  Future<User> addCapability(String capability, {String? displayName}) async {
    final j = await client.post<Map<String, dynamic>>(
      '/me/capabilities/${capability.toLowerCase()}',
      body: capability == 'DEMAND' && displayName != null ? {'demand_display_name': displayName} : null,
      headers: {'Idempotency-Key': idempotencyKey()},
    );
    await client.store.saveTokens(access: j['access_token'] as String);
    return User.fromJson(Map<String, dynamic>.from(j['me'] as Map));
  }

  // ---------------------------------------------------------------- catalog + media
  Future<List<ServiceFormConfig>> serviceForms() async {
    final j = await client.get<Map<String, dynamic>>('/catalog/service-forms');
    return [for (final i in j['items'] as List) ServiceFormConfig.fromJson(Map.from(i as Map))];
  }

  Future<Locality?> nearestLocality(double lat, double lng) async {
    final j = await client.get<Map<String, dynamic>>(
      '/catalog/localities',
      query: {'near_lat': lat, 'near_lng': lng, 'limit': 1},
    );
    final items = j['items'] as List;
    return items.isEmpty ? null : Locality.fromJson(Map.from(items.first as Map));
  }

  /// Any active locality: the map's starting point when the phone has no location fix.
  Future<Locality?> firstLocality() async {
    final items = (await client.get<Map<String, dynamic>>('/catalog/localities', query: {'limit': 1}))['items'] as List;
    return items.isEmpty ? null : Locality.fromJson(Map.from(items.first as Map));
  }

  /// One multipart call: returns (media_id, signed url).
  Future<(String, String)> uploadPhoto(String path, {String kind = 'JOB_PHOTO'}) async {
    final form = FormData.fromMap({'kind': kind, 'file': await MultipartFile.fromFile(path)});
    final j = await client.post<Map<String, dynamic>>('/media/upload-direct', body: form);
    return ('${j['media_id']}', '${j['url']}');
  }

  Future<String> mediaUrl(String mediaId) async =>
      '${(await client.get<Map<String, dynamic>>('/media/$mediaId'))['url']}';

  // ---------------------------------------------------------------- jobs
  Future<List<Job>> myJobs() async {
    final j = await client.get<Map<String, dynamic>>('/jobs', query: {'view': 'mine'});
    return [for (final i in j['items'] as List) Job.fromJson(Map.from(i as Map))];
  }

  Future<Job> job(String id) async => Job.fromJson(await client.get<Map<String, dynamic>>('/jobs/$id'));

  Future<Job> createInstantJob({
    required String tradeCode,
    required String title,
    required String localityId,
    required double lat,
    required double lng,
    required int payPaise,
    required bool payNegotiable,
    required int arriveWithinMin,
    String? issueCategory,
    List<String> checklist = const [],
    String? description,
    String? addressLine,
    String? beforePhotoMediaId,
  }) async => Job.fromJson(
    await client.post<Map<String, dynamic>>(
      '/jobs',
      body: {
        'demand_type': 'INSTANT',
        'title': title,
        'locality_id': localityId,
        'lat': lat,
        'lng': lng,
        'arrive_within_min': arriveWithinMin,
        'issue_category': ?issueCategory,
        'checklist': checklist,
        if (description != null && description.isNotEmpty) 'description': description,
        if (addressLine != null && addressLine.isNotEmpty) 'address_line': addressLine,
        'before_photo_media_id': ?beforePhotoMediaId,
        'positions': [
          {'trade_code': tradeCode, 'pay_paise': payPaise, 'pay_unit': 'JOB', 'pay_negotiable': payNegotiable},
        ],
      },
    ),
  );

  Future<Job> publishJob(String id) async => Job.fromJson(await client.post<Map<String, dynamic>>('/jobs/$id/publish'));

  Future<Job> cancelJob(String id) async =>
      Job.fromJson(await client.post<Map<String, dynamic>>('/jobs/$id/cancel', body: {'reason': 'Cancelled in app'}));

  /// Clone a finished job into a new draft, then publish it (both count toward the 5/day limit).
  Future<Job> repostJob(String id) async {
    final draft = Job.fromJson(await client.post<Map<String, dynamic>>('/jobs/$id/repost'));
    return publishJob(draft.id);
  }

  // ---------------------------------------------------------------- assignments
  Future<List<Assignment>> assignments() async {
    final j = await client.get<Map<String, dynamic>>('/assignments');
    return [for (final i in j['items'] as List) Assignment.fromJson(Map.from(i as Map))];
  }

  Future<Assignment> assignment(String id) async =>
      Assignment.fromJson(await client.get<Map<String, dynamic>>('/assignments/$id'));

  /// Client: COMPLETION_PENDING -> COMPLETED (no body).
  Future<void> verifyCompletion(String assignmentId) => client.post<dynamic>('/assignments/$assignmentId/completion');

  Future<void> review(String assignmentId, {required int overall, String? comment, Map<String, int>? scores}) =>
      client.put<dynamic>(
        '/assignments/$assignmentId/review',
        body: {
          'overall_score': overall,
          if (comment != null && comment.trim().isNotEmpty) 'comment': comment.trim(),
          if (scores != null && scores.isNotEmpty) 'scores': scores,
        },
      );

  // ---------------------------------------------------------------- worker (partner app)
  Future<List<CatalogItem>> trades() async {
    final j = await client.get<Map<String, dynamic>>('/catalog/trades');
    return [for (final i in j['items'] as List) CatalogItem.fromJson(Map.from(i as Map))];
  }

  Future<List<CatalogItem>> skills(List<String> tradeCodes) async {
    if (tradeCodes.isEmpty) return const [];
    final j = await client.get<Map<String, dynamic>>('/catalog/skills', query: {'trade': tradeCodes});
    return [for (final i in j['items'] as List) CatalogItem.fromJson(Map.from(i as Map))];
  }

  /// Null until the worker saves a profile for the first time.
  Future<WorkerProfile?> workerProfile() async {
    try {
      return WorkerProfile.fromJson(await client.get<Map<String, dynamic>>('/worker/profile'));
    } on ApiException catch (e) {
      if (e.code == 'PROFILE_NOT_FOUND') return null;
      rethrow;
    }
  }

  /// PUT replaces trades and skills; then publish so the worker can accept jobs at once.
  Future<WorkerProfile> saveAndPublishWorkerProfile({
    required String displayName,
    required String localityId,
    required double lat,
    required double lng,
    required double radiusKm,
    required String primaryTrade,
    required List<String> otherTrades,
    required int experienceYears,
    required int? dailyPaise,
    required List<String> skills,
  }) async {
    Map<String, dynamic> trade(String code, bool primary) => {
      'trade_code': code,
      'is_primary': primary,
      'experience_years': experienceYears,
      'expected_daily_paise': ?dailyPaise,
    };
    await client.put<dynamic>(
      '/worker/profile',
      body: {
        'display_name': displayName,
        'locality_id': localityId,
        'lat': lat,
        'lng': lng,
        'service_radius_km': radiusKm,
        'trades': [trade(primaryTrade, true), for (final t in otherTrades) trade(t, false)],
        'skills': skills,
      },
    );
    return WorkerProfile.fromJson(await client.post<Map<String, dynamic>>('/worker/profile/publish'));
  }

  /// The stored "available now" flag (dispatch offers). Live pushes use the WebSocket duty message.
  Future<void> setAvailable(bool on) =>
      client.put<dynamic>('/worker/availability', body: {'available_now': on, if (on) 'hours': 12});

  Future<List<Job>> nearbyJobs({double? lat, double? lng}) async {
    final j = await client.get<Map<String, dynamic>>(
      '/jobs',
      query: {
        'feed': 'nearby',
        if (lat != null && lng != null) ...{'lat': lat, 'lng': lng},
      },
    );
    return [for (final i in j['items'] as List) Job.fromJson(Map.from(i as Map))];
  }

  /// First claim wins. Returns the new assignment id.
  Future<String> acceptJob(String jobId) async =>
      '${(await client.post<Map<String, dynamic>>('/jobs/$jobId/accept'))['assignment_id']}';

  Future<void> startAssignment(String assignmentId, {String? code, String? qrToken}) =>
      client.post<dynamic>('/assignments/$assignmentId/start', body: {'start_code': ?code, 'qr_token': ?qrToken});

  /// Worker: IN_PROGRESS -> COMPLETION_PENDING (after photo + note + payment received).
  Future<void> submitCompletion(String assignmentId, {required String afterPhotoId, required String note}) =>
      client.post<dynamic>(
        '/assignments/$assignmentId/completion',
        body: {'after_photo_media_id': afterPhotoId, 'completion_note': note, 'payment_received_confirmed': true},
      );

  // ---------------------------------------------------------------- scheduled jobs (project / regular)
  /// A PROJECT (some days, from a start date) or EMPLOYMENT (regular job) post. Workers apply.
  Future<Job> createScheduledJob({
    required String demandType, // PROJECT | EMPLOYMENT
    required String tradeCode,
    required String title,
    required String localityId,
    required double lat,
    required double lng,
    required int payPaise,
    required String payUnit, // DAY | MONTH | JOB
    required bool payNegotiable,
    required int openings,
    DateTime? startAt,
    int? durationDays,
    String? employmentType, // FULL_TIME | PART_TIME | CONTRACT
    String? description,
    String? addressLine,
    List<String> checklist = const [],
    String? issueCategory,
  }) async => Job.fromJson(
    await client.post<Map<String, dynamic>>(
      '/jobs',
      body: {
        'demand_type': demandType,
        'title': title,
        'locality_id': localityId,
        'lat': lat,
        'lng': lng,
        if (startAt != null) 'start_at': startAt.toUtc().toIso8601String(),
        'duration_days': ?durationDays,
        'employment_type': ?employmentType,
        'issue_category': ?issueCategory,
        'checklist': checklist,
        if (description != null && description.isNotEmpty) 'description': description,
        if (addressLine != null && addressLine.isNotEmpty) 'address_line': addressLine,
        'positions': [
          {
            'trade_code': tradeCode,
            'openings': openings,
            'pay_paise': payPaise,
            'pay_unit': payUnit,
            'pay_negotiable': payNegotiable,
          },
        ],
      },
    ),
  );

  /// Public: workers of a trade around a point, for the line above "Post job".
  Future<Supply> supply(String tradeCode, double lat, double lng) async => Supply.fromJson(
    await client.get<Map<String, dynamic>>('/catalog/supply', query: {'trade_code': tradeCode, 'lat': lat, 'lng': lng}),
  );

  Future<List<JobApplication>> applications(String jobId) async {
    final j = await client.get<Map<String, dynamic>>('/jobs/$jobId/applications');
    return [for (final i in j['items'] as List) JobApplication(Map.from(i as Map))];
  }

  Future<String?> selectApplication(String applicationId) async =>
      (await client.post<Map<String, dynamic>>('/applications/$applicationId/select'))['assignment_id'] as String?;

  Future<List<Candidate>> candidates(String positionId) async {
    final j = await client.get<Map<String, dynamic>>('/positions/$positionId/candidates', query: {'limit': 20});
    return [for (final i in j['items'] as List) Candidate(Map.from(i as Map))];
  }

  Future<void> sendOffer(String positionId, String workerUserId) =>
      client.post<dynamic>('/positions/$positionId/offers', body: {'worker_user_id': workerUserId});

  /// Either side, while CONFIRMED or IN_PROGRESS.
  Future<void> cancelAssignment(String assignmentId, String reason) =>
      client.post<dynamic>('/assignments/$assignmentId/cancel', body: {'reason': reason});

  // ---------------------------------------------------------------- worker: offers + applications
  Future<List<Job>> projectFeed() async {
    final j = await client.get<Map<String, dynamic>>('/jobs', query: {'view': 'feed'});
    return [for (final i in j['items'] as List) Job.fromJson(Map.from(i as Map))];
  }

  Future<void> apply(String positionId, {String? message}) => client.post<dynamic>(
    '/positions/$positionId/applications',
    body: {if (message != null && message.trim().isNotEmpty) 'message': message.trim()},
  );

  Future<List<Offer>> offers() async {
    final j = await client.get<Map<String, dynamic>>('/offers');
    return [for (final i in j['items'] as List) Offer(Map.from(i as Map))];
  }

  /// Returns the new assignment id.
  Future<String?> acceptOffer(String offerId) async =>
      (await client.post<Map<String, dynamic>>('/offers/$offerId/accept'))['assignment_id'] as String?;

  Future<void> declineOffer(String offerId) => client.post<dynamic>('/offers/$offerId/decline');

  // ---------------------------------------------------------------- notifications
  Future<List<AppNotification>> notifications() async {
    final j = await client.get<Map<String, dynamic>>('/notifications');
    return [for (final i in j['items'] as List) AppNotification(Map.from(i as Map))];
  }

  Future<int> unreadCount() async =>
      ((await client.get<Map<String, dynamic>>('/notifications/unread-count'))['count'] as int?) ?? 0;

  Future<void> readAllNotifications() => client.post<dynamic>('/notifications/read-all');

  Future<bool> serverReachable() async {
    try {
      await client.get<dynamic>('/health/live');
      return true;
    } catch (_) {
      return false;
    }
  }
}
