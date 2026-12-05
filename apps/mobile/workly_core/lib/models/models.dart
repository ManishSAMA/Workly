/// Plain models for the API shapes the two apps read. Lenient parsing: unknown fields are ignored.
library;

DateTime? _date(Object? v) => v == null ? null : DateTime.tryParse('$v')?.toLocal();
double? _num(Object? v) => v == null ? null : (v is num ? v.toDouble() : double.tryParse('$v'));
List<String> _strings(Object? v) => v is List ? v.map((e) => '$e').toList() : const [];

/// The caller's account (`GET /me`, or `user` in a sign-in response).
class User {
  User({
    required this.id,
    required this.displayName,
    required this.capabilities,
    required this.pendingConsents,
    this.phone,
    this.email,
    this.version,
    this.hasWorkerProfile = false,
  });

  final String id;
  final String? displayName, phone, email;
  final List<String> capabilities, pendingConsents;
  final int? version;
  final bool hasWorkerProfile;

  bool get isDemand => capabilities.contains('DEMAND');
  bool get isWorker => capabilities.contains('WORKER');
  String get firstName => (displayName ?? '').split(' ').first;

  factory User.fromJson(Map<String, dynamic> j) => User(
    id: '${j['id']}',
    displayName: j['display_name'] as String?,
    capabilities: _strings(j['capabilities']),
    pendingConsents: _strings(j['pending_consents']),
    phone: (j['phone_e164'] as String?)?.isEmpty == true ? null : j['phone_e164'] as String?,
    email: j['email'] as String?,
    version: j['version'] as int?,
    hasWorkerProfile: j['has_worker_profile'] == true,
  );
}

class Choice {
  const Choice(this.code, this.label);
  final String code, label;
  factory Choice.fromJson(Map<String, dynamic> j) => Choice('${j['code']}', '${j['label']}');
}

/// One trade of the dynamic service-request form (`GET /catalog/service-forms`).
class ServiceFormConfig {
  ServiceFormConfig({required this.tradeCode, required this.tradeLabel, required this.issues, required this.checklist});

  final String tradeCode, tradeLabel;
  final List<Choice> issues, checklist;

  String issueLabel(String? code) => issues.where((c) => c.code == code).map((c) => c.label).firstOrNull ?? '';

  factory ServiceFormConfig.fromJson(Map<String, dynamic> j) => ServiceFormConfig(
    tradeCode: '${j['trade_code']}',
    tradeLabel: '${j['trade_label']}',
    issues: [for (final c in (j['issue_categories'] as List? ?? [])) Choice.fromJson(Map.from(c as Map))],
    checklist: [for (final c in (j['checklist_options'] as List? ?? [])) Choice.fromJson(Map.from(c as Map))],
  );
}

class Locality {
  Locality({required this.id, required this.name, required this.city, required this.lat, required this.lng});
  final String id, name, city;
  final double lat, lng;

  /// "DLF Phase 3, Gurugram": the seeded names often contain the city already.
  String get label => name.toLowerCase().contains(city.toLowerCase()) ? name : '$name, $city';

  factory Locality.fromJson(Map<String, dynamic> j) => Locality(
    id: '${j['id']}',
    name: '${j['name_en']}',
    city: '${j['city'] ?? ''}',
    lat: _num(j['lat'])!,
    lng: _num(j['lng'])!,
  );
}

/// A job as its owner sees it (`/jobs` list and detail) or a nearby-feed item (worker).
class Job {
  Job({
    required this.id,
    required this.status,
    required this.title,
    required this.tradeCode,
    required this.raw,
    this.issueCategory,
    this.checklist = const [],
    this.localityName,
    this.lat,
    this.lng,
    this.payPaise,
    this.payNegotiable = false,
    this.beforePhotoMediaId,
    this.beforePhotoUrl,
    this.description,
    this.createdAt,
    this.expiresAt,
    this.distanceKm,
    this.clientName,
    this.clientRating,
    this.arriveWithinMin,
  });

  final String id, status, title;
  final String? tradeCode, issueCategory, localityName, beforePhotoMediaId, beforePhotoUrl, description;
  final List<String> checklist;
  final double? lat, lng, distanceKm, clientRating;
  final int? payPaise, arriveWithinMin;
  final bool payNegotiable;
  final DateTime? createdAt, expiresAt;
  final String? clientName;
  final Map<String, dynamic> raw;

  // Read straight from the API shape (job detail has `positions[0]`; feed items are flat).
  Map<String, dynamic> get _position {
    final positions = raw['positions'] as List?;
    return positions != null && positions.isNotEmpty ? Map<String, dynamic>.from(positions.first as Map) : raw;
  }

  String get demandType => '${raw['demand_type'] ?? 'INSTANT'}';
  bool get isInstant => demandType == 'INSTANT';
  DateTime? get startAt => _date(raw['start_at']);
  int? get durationDays => raw['duration_days'] as int?;
  String? get employmentType => raw['employment_type'] as String?;
  String? get positionId => (_position['id'] ?? raw['position_id']) as String?;
  int get openings => (_position['openings'] as int?) ?? 1;
  int get filledCount => (_position['filled_count'] as int?) ?? 0;
  String get payUnit => '${_position['pay_unit'] ?? 'JOB'}';
  String? get tradeLabel => (_position['trade_label'] ?? raw['trade_label']) as String?;
  String? get myApplicationStatus => raw['my_application_status'] as String?;

  static const repostable = {'COMPLETED', 'CANCELLED', 'EXPIRED'};
  bool get canRepost => repostable.contains(status);
  bool get isActive => const {'DRAFT', 'OPEN', 'PARTIALLY_FILLED', 'FILLED'}.contains(status);

  factory Job.fromJson(Map<String, dynamic> j) {
    final positions = (j['positions'] as List?) ?? const [];
    final p = positions.isNotEmpty ? Map<String, dynamic>.from(positions.first as Map) : j;
    return Job(
      id: '${j['id'] ?? j['job_id']}',
      status: '${j['status'] ?? 'OPEN'}',
      title: '${j['title']}',
      tradeCode: p['trade_code'] as String?,
      issueCategory: j['issue_category'] as String?,
      checklist: _strings(j['checklist']),
      localityName: j['locality_name'] as String?,
      lat: _num(j['lat']),
      lng: _num(j['lng']),
      payPaise: p['pay_paise'] as int?,
      payNegotiable: p['pay_negotiable'] == true,
      beforePhotoMediaId: j['before_photo_media_id'] as String?,
      beforePhotoUrl: j['before_photo_url'] as String?,
      description: j['description'] as String?,
      createdAt: _date(j['created_at']),
      expiresAt: _date(j['expires_at']),
      distanceKm: _num(j['distance_km']),
      clientName: j['client_name'] as String?,
      clientRating: _num(j['client_rating']),
      arriveWithinMin: j['arrive_within_min'] as int?,
      raw: j,
    );
  }
}

class ReviewState {
  ReviewState({required this.canReview, this.myScore, this.windowClosesAt});
  final bool canReview;
  final int? myScore;
  final DateTime? windowClosesAt;

  factory ReviewState.fromJson(Map<String, dynamic> j) => ReviewState(
    canReview: j['can_review'] == true,
    myScore: j['my_score'] as int?,
    windowClosesAt: _date(j['window_closes_at']),
  );
}

/// One hire (`/assignments`). Client-only fields (start code, QR, worker details, proof) are null
/// in the worker's projection: the server never sends them there.
class Assignment {
  Assignment({
    required this.id,
    required this.jobId,
    required this.status,
    required this.title,
    required this.myRole,
    this.tradeCode,
    this.localityName,
    this.addressLine,
    this.payPaise,
    this.workerName,
    this.hirerName,
    this.contactPhone,
    this.startCode,
    this.qrToken,
    this.workerTradeLabel,
    this.workerExperienceYears,
    this.workerRating,
    this.completionNote,
    this.afterPhotoUrl,
    this.createdAt,
    this.startedAt,
    this.completedAt,
    this.review,
    this.siteLat,
    this.siteLng,
    this.description,
    this.issueCategory,
    this.checklist = const [],
    this.beforePhotoUrl,
    this.workerDistanceKm,
    this.demandType = 'INSTANT',
    this.payUnit = 'JOB',
  });

  final String id, jobId, status, title, myRole;
  final double? workerDistanceKm; // client view: worker base -> site
  final String demandType, payUnit;
  final String? tradeCode, localityName, addressLine, workerName, hirerName, contactPhone;
  final String? startCode, qrToken, workerTradeLabel, completionNote, afterPhotoUrl;
  final int? payPaise, workerExperienceYears;
  final double? workerRating;
  final DateTime? createdAt, startedAt, completedAt;
  final ReviewState? review;
  // Worker-only (live states): the exact site point for navigation, and the job details.
  final double? siteLat, siteLng;
  final String? description, issueCategory, beforePhotoUrl;
  final List<String> checklist;

  bool get isLive => const {'CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'}.contains(status);

  factory Assignment.fromJson(Map<String, dynamic> j) => Assignment(
    id: '${j['id']}',
    jobId: '${j['job_id']}',
    status: '${j['status']}',
    title: '${j['title']}',
    myRole: '${j['my_role']}',
    tradeCode: j['trade_code'] as String?,
    localityName: j['locality_name'] as String?,
    addressLine: j['address_line'] as String?,
    payPaise: j['pay_paise'] as int?,
    workerName: j['worker_name'] as String?,
    hirerName: j['hirer_name'] as String?,
    contactPhone: j['contact_phone'] as String?,
    startCode: j['start_code'] as String?,
    qrToken: j['qr_token'] as String?,
    workerTradeLabel: j['worker_trade_label'] as String?,
    workerExperienceYears: j['worker_experience_years'] as int?,
    workerRating: _num(j['worker_rating']),
    completionNote: j['completion_note'] as String?,
    afterPhotoUrl: j['after_photo_url'] as String?,
    createdAt: _date(j['created_at']),
    startedAt: _date(j['started_at']),
    completedAt: _date(j['completed_at']),
    review: j['review'] is Map ? ReviewState.fromJson(Map<String, dynamic>.from(j['review'] as Map)) : null,
    siteLat: _num(j['site_lat']),
    siteLng: _num(j['site_lng']),
    description: j['description'] as String?,
    issueCategory: j['issue_category'] as String?,
    checklist: _strings(j['checklist']),
    beforePhotoUrl: j['before_photo_url'] as String?,
    workerDistanceKm: _num(j['worker_distance_km']),
    demandType: '${j['demand_type'] ?? 'INSTANT'}',
    payUnit: '${j['pay_unit'] ?? 'JOB'}',
  );
}

/// A trade or a skill from the catalog.
class CatalogItem {
  const CatalogItem(this.code, this.label, {this.tradeCode});
  final String code, label;
  final String? tradeCode; // skills only

  factory CatalogItem.fromJson(Map<String, dynamic> j) =>
      CatalogItem('${j['code']}', '${j['label_en']}', tradeCode: j['trade_code'] as String?);
}

/// One trade on a worker profile.
class WorkerTrade {
  const WorkerTrade({
    required this.code,
    required this.label,
    required this.isPrimary,
    required this.experienceYears,
    this.dailyPaise,
  });
  final String code, label;
  final bool isPrimary;
  final int experienceYears;
  final int? dailyPaise;

  factory WorkerTrade.fromJson(Map<String, dynamic> j) => WorkerTrade(
    code: '${j['trade_code']}',
    label: '${j['label_en'] ?? j['trade_code']}',
    isPrimary: j['is_primary'] == true,
    experienceYears: (j['experience_years'] as int?) ?? 0,
    dailyPaise: j['expected_daily_paise'] as int?,
  );
}

/// The worker's own profile (`GET /worker/profile`).
class WorkerProfile {
  WorkerProfile({
    required this.displayName,
    required this.localityId,
    required this.radiusKm,
    required this.trades,
    required this.skills,
    required this.availableNow,
    required this.published,
    this.localityName,
    this.lat,
    this.lng,
    this.rating,
    this.completed = 0,
  });

  final String displayName, localityId;
  final String? localityName;
  final double? lat, lng; // snapped display point of the base (the exact base is never returned)
  final double radiusKm;
  final List<WorkerTrade> trades;
  final List<String> skills;
  final bool availableNow, published;
  final double? rating;
  final int completed;

  WorkerTrade? get primary => trades.where((t) => t.isPrimary).firstOrNull ?? trades.firstOrNull;
  List<String> get tradeCodes => [for (final t in trades) t.code];

  factory WorkerProfile.fromJson(Map<String, dynamic> j) {
    final loc = Map<String, dynamic>.from((j['locality'] as Map?) ?? const {});
    final rep = Map<String, dynamic>.from((j['reputation'] as Map?) ?? const {});
    return WorkerProfile(
      displayName: '${j['display_name'] ?? ''}',
      localityId: '${j['locality_id'] ?? ''}',
      localityName: loc['name_en'] as String?,
      lat: _num(loc['lat']),
      lng: _num(loc['lng']),
      radiusKm: _num(j['service_radius_km']) ?? 10,
      trades: [for (final t in (j['trades'] as List? ?? [])) WorkerTrade.fromJson(Map.from(t as Map))],
      skills: [for (final k in (j['skills'] as List? ?? [])) '${(k as Map)['code']}'],
      availableNow: j['available_now'] == true,
      published: j['publication_state'] == 'PUBLISHED',
      rating: _num(rep['smoothed_score']),
      completed: (rep['completed_assignments'] as int?) ?? 0,
    );
  }
}

/// An offer to a worker (instant dispatch or picked by a hirer). `GET /offers`.
class Offer {
  Offer(this.raw);
  final Map<String, dynamic> raw;
  String get id => '${raw['id']}';
  String get status => '${raw['status']}';
  String get jobId => '${raw['job_id']}';
  String get title => '${raw['title']}';
  String get demandType => '${raw['demand_type']}';
  String? get tradeCode => raw['trade_code'] as String?;
  String? get localityName => raw['locality_name'] as String?;
  String? get hirerName => raw['hirer_name'] as String?;
  int? get payPaise => raw['pay_paise'] as int?;
  String get payUnit => '${raw['pay_unit'] ?? 'JOB'}';
  double? get distanceKm => _num(raw['distance_km']);
  DateTime? get expiresAt => _date(raw['expires_at']);
  DateTime? get startAt => _date(raw['start_at']);
  bool get viaDispatch => raw['via_dispatch'] == true;
  bool get isOpen => status == 'SENT' && (expiresAt == null || expiresAt!.isAfter(DateTime.now()));
}

/// A worker's application, as the hirer sees it. `GET /jobs/{id}/applications`.
class JobApplication {
  JobApplication(this.raw);
  final Map<String, dynamic> raw;
  String get id => '${raw['id']}';
  String get status => '${raw['status']}';
  String get workerId => '${raw['worker_user_id']}';
  String? get name => raw['display_name'] as String?;
  String? get message => raw['message'] as String?;
  double? get score => _num(raw['match_score']);
  double? get rating => _num(raw['rating']);
}

/// A ranked worker for a position. `GET /positions/{id}/candidates`.
class Candidate {
  Candidate(this.raw);
  final Map<String, dynamic> raw;
  String get userId => '${raw['user_id']}';
  String? get name => raw['display_name'] as String?;
  double? get distanceKm => _num(raw['distance_km']);
  int? get experienceYears => raw['experience_years'] as int?;
  bool get availableNow => raw['available_now'] == true;
  double? get rating => _num(raw['rating']);
  int get reviewCount => (raw['review_count'] as int?) ?? 0;
  int? get expectedPaise => raw['expected_paise'] as int?;
  List<String> get reasons => [
    for (final r in (raw['reasons'] as List? ?? [])) r is Map ? '${r['text'] ?? r['label'] ?? r}' : '$r',
  ];
}

class AppNotification {
  AppNotification(this.raw);
  final Map<String, dynamic> raw;
  String get id => '${raw['id']}';
  String get kind => '${raw['kind']}';
  String get title => '${raw['title'] ?? ''}';
  String? get body => raw['body'] as String?;
  bool get unread => raw['read_at'] == null;
  DateTime? get createdAt => _date(raw['created_at']);
  Map<String, dynamic> get data => Map<String, dynamic>.from((raw['data'] as Map?) ?? const {});
}

/// Public counts for the line above "Post job".
class Supply {
  Supply({required this.nearby, required this.availableNow, this.typicalAcceptMin});
  final int nearby, availableNow;
  final int? typicalAcceptMin;
  factory Supply.fromJson(Map<String, dynamic> j) => Supply(
    nearby: (j['workers_nearby'] as int?) ?? 0,
    availableNow: (j['available_now'] as int?) ?? 0,
    typicalAcceptMin: j['typical_accept_min'] as int?,
  );
}

/// "/day", "/month", "/hour" or "" (per job) for a pay unit.
String perUnit(String unit) => switch (unit) {
  'HOUR' => '/hour',
  'DAY' => '/day',
  'MONTH' => '/month',
  _ => '',
};

/// "₹800" from integer paise (money is always integer paise on the wire, ADR-017).
String rupees(int? paise) {
  if (paise == null) return '—';
  final r = paise ~/ 100;
  final s = r.toString();
  // Indian grouping: 1,23,456
  if (s.length <= 3) return '₹$s';
  final last3 = s.substring(s.length - 3);
  var rest = s.substring(0, s.length - 3);
  final parts = <String>[];
  while (rest.length > 2) {
    parts.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) parts.insert(0, rest);
  return '₹${parts.join(',')},$last3';
}
