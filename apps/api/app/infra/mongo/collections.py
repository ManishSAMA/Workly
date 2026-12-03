"""Registry of every MongoDB collection with its validator and indexes (DB §6.1–§6.9).

The validators and indexes below are copied from the Database Design document, section
by section, so a reviewer can compare them line by line. The m0001 migration and the
test fixtures both read COLLECTIONS, so tests always run against the production schema.

Ownership: each collection is read and written only by the module named in its comment.
"""

# ruff: noqa: E501
# fmt: off
from pymongo import ASCENDING as ASC  # noqa: N811
from pymongo import DESCENDING as DESC
from pymongo import IndexModel

from app.infra.mongo.schema_helpers import (  # noqa: F401
    BOOL,
    DATE,
    DATE_OR_NULL,
    INT,
    UUID,
    UUID_OR_NULL,
    enum,
    int_range,
    number_range,
    obj,
    string,
    validator,
)

# ----------------------------------------------------------------------
# DB §6.1 notifications (owner: notifications module)
# ----------------------------------------------------------------------
NOTIFICATIONS_VALIDATOR = validator(
    required=["_id", "recipient_id", "template", "category", "data", "link_path", "dedupe_key",
              "is_read", "read_at", "source_job_id", "is_demo", "created_at", "expire_at"],
    properties={
        "_id": UUID,
        "recipient_id": UUID,
        "template": string(3, 80, r"^[a-z_]+\.[a-z_]+$"),
        "category": enum("TRANSACTIONAL", "OPTIONAL"),
        "data": {"bsonType": "object", "maxProperties": 20},
        "link_path": string(1, 200, r"^/"),
        "dedupe_key": string(1, 200),
        "is_read": BOOL,
        "read_at": DATE_OR_NULL,
        "source_job_id": UUID,
        "is_demo": BOOL,
        "created_at": DATE,
        "expire_at": DATE,
    },
)

NOTIFICATIONS_INDEXES = [
    # Inbox page, newest first; _id breaks ties for stable cursor pagination.
    IndexModel([("recipient_id", ASC), ("created_at", DESC), ("_id", DESC)], name="ix_inbox"),
    # Unread badge count.
    IndexModel([("recipient_id", ASC), ("is_read", ASC)], name="ix_unread"),
    # Idempotency: a retried handler cannot create a second copy.
    IndexModel([("recipient_id", ASC), ("dedupe_key", ASC)], name="uq_recipient_dedupe", unique=True),
    # Retention.
    IndexModel([("expire_at", ASC)], name="ttl_expire_at", expireAfterSeconds=0),
]


# ----------------------------------------------------------------------
# DB §6.2 notification_preferences (owner: notifications module)
# ----------------------------------------------------------------------
HHMM = string(5, 5, r"^([01][0-9]|2[0-3]):[0-5][0-9]$")

NOTIFICATION_PREFERENCES_VALIDATOR = validator(
    required=["_id", "categories", "quiet_hours", "schema_version", "version", "created_at", "updated_at"],
    properties={
        "_id": UUID,
        "categories": obj(
            required=["new_nearby_jobs", "review_reminders", "job_updates", "product_news"],
            properties={"new_nearby_jobs": BOOL, "review_reminders": BOOL,
                        "job_updates": BOOL, "product_news": BOOL}),
        "quiet_hours": obj(required=["start", "end"], properties={"start": HHMM, "end": HHMM}, nullable=True),
        "schema_version": int_range(1, 1),
        "version": int_range(1, 2_000_000_000),
        "created_at": DATE,
        "updated_at": DATE,
    },
)
NOTIFICATION_PREFERENCES_INDEXES: list[IndexModel] = []   # _id lookup only


# ----------------------------------------------------------------------
# DB §6.3 voice_extractions (owner: voice module)
# ----------------------------------------------------------------------
def proposed(value_schema: dict, extra: dict | None = None) -> dict:
    """One proposed field: {value, confidence, heard_as, ...}. value=None means 'not found' (VOICE-005)."""
    props = {"value": value_schema,
             "confidence": number_range(0, 1, nullable=True),
             "heard_as": string(0, 120, nullable=True)}
    props.update(extra or {})
    return obj(required=["value", "confidence"], properties=props, nullable=True)

TRADE_CODE = r"^[a-z_]{2,40}$"

PROPOSED_FIELDS = obj(
    required=[],
    properties={
        "display_name": proposed(string(2, 60, nullable=True)),
        "primary_trade": proposed(string(2, 40, TRADE_CODE, nullable=True)),
        "skills": proposed({"bsonType": ["array", "null"], "maxItems": 20,
                            "items": string(2, 40, TRADE_CODE)}),
        "experience_years": proposed(int_range(0, 60, nullable=True)),
        "locality_text": proposed(string(1, 120, nullable=True), {"locality_id": UUID_OR_NULL}),
        "service_radius_km": proposed(number_range(1, 50, nullable=True)),
        "expected_daily_wage_paise": proposed(int_range(10_000, 1_000_000, nullable=True)),  # Rs 100 - Rs 10,000
        "availability": proposed({"bsonType": ["object", "null"]}),
    },
    nullable=True,
)

VOICE_STATUS = ("PENDING", "TRANSCRIBING", "EXTRACTING", "SUCCEEDED", "FAILED", "ABANDONED")

VOICE_EXTRACTIONS_VALIDATOR = validator(
    required=["_id", "user_id", "audio_media_id", "language_hint", "status", "status_history", "consent",
              "proposed_fields", "missing_fields", "extraction_schema_version", "stt_model", "extractor",
              "extractor_version", "timings_ms", "failure_code", "confirmed_at",
              "created_at", "updated_at", "expire_at"],
    properties={
        "_id": UUID,
        "user_id": UUID,
        "audio_media_id": UUID_OR_NULL,
        "language_hint": enum("hi", "en"),
        "status": enum(*VOICE_STATUS),
        "status_history": {"bsonType": "array", "maxItems": 10, "items": obj(
            required=["status", "at"],
            properties={"status": enum(*VOICE_STATUS), "at": DATE, "code": string(0, 40, nullable=True)})},
        "consent": obj(required=["notice_version", "processor"],
                       properties={"notice_version": string(1, 40), "processor": string(1, 80)}),
        "proposed_fields": PROPOSED_FIELDS,
        "missing_fields": {"bsonType": "array", "maxItems": 10, "items": string(1, 40)},
        "extraction_schema_version": int_range(1, 100),
        "stt_model": string(1, 80, nullable=True),
        "extractor": enum("RULES", "LLM", nullable=True),
        "extractor_version": string(1, 40, nullable=True),
        "timings_ms": obj(required=["transcribe", "extract"],
                          properties={"transcribe": int_range(0, 3_600_000, nullable=True),
                                      "extract": int_range(0, 3_600_000, nullable=True)}),
        "failure_code": enum("AUDIO_UNREADABLE", "STT_FAILED", "EXTRACTION_INVALID", "TIMEOUT",
                             "CONSENT_WITHDRAWN", nullable=True),
        "confirmed_at": DATE_OR_NULL,
        "created_at": DATE,
        "updated_at": DATE,
        "expire_at": DATE,
    },
)

VOICE_EXTRACTIONS_INDEXES = [
    IndexModel([("user_id", ASC), ("created_at", DESC)], name="ix_user_recent"),     # "my extractions", ownership
    IndexModel([("status", ASC), ("updated_at", ASC)], name="ix_status_age"),        # abandon sweep (24 h)
    IndexModel([("expire_at", ASC)], name="ttl_expire_at", expireAfterSeconds=0),
]


# ----------------------------------------------------------------------
# DB §6.4 match_events (owner: matching module)
# ----------------------------------------------------------------------
COMPONENT = number_range(0, 100)
DISTANCE_BAND = enum("0-1", "1-3", "3-5", "5-10", "10+")

MATCH_EVENTS_VALIDATOR = validator(
    required=["_id", "context", "requester_id", "position_id", "config_version", "filters",
              "results", "result_count", "page", "latency_ms", "is_demo", "created_at"],
    properties={
        "_id": UUID,
        "context": enum("WORKER_SEARCH", "JOB_FEED", "DISPATCH", "PREVIEW", "APPLICATION"),
        "requester_id": UUID_OR_NULL,
        "position_id": UUID_OR_NULL,
        "config_version": string(6, 40, r"^mc-[0-9]{4}-[0-9]{2}-v[0-9]+$"),
        "filters": obj(required=[], properties={
            "trade_code": string(2, 40, nullable=True),
            "radius_band": enum("0-1", "1-3", "3-5", "5-10", "10+", nullable=True),
            "availability": enum("NOW", "NOW_OR_SOON", "ANY", nullable=True),
            "demand_type": enum("INSTANT", "PROJECT", "EMPLOYMENT", nullable=True),
            "min_pay_paise": int_range(0, 100_000_000, nullable=True),
            "min_experience_years": int_range(0, 60, nullable=True),
            "locality_id": UUID_OR_NULL,
        }),
        "results": {"bsonType": "array", "maxItems": 500, "items": obj(
            required=["subject_id", "rank", "score", "components", "distance_band"],
            properties={
                "subject_id": UUID_OR_NULL,          # null after the subject's account is deleted
                "rank": int_range(1, 500),
                "score": number_range(0, 100),
                "components": obj(required=["S", "D", "A", "E", "R", "W"],
                                  properties={k: COMPONENT for k in "SDAERW"}),
                "distance_band": DISTANCE_BAND,
            })},
        "result_count": int_range(0, 100_000),
        "page": int_range(1, 1000),
        "latency_ms": int_range(0, 600_000),
        "is_demo": BOOL,
        "created_at": DATE,
    },
)

MATCH_EVENTS_INDEXES = [
    IndexModel([("requester_id", ASC), ("created_at", DESC)], name="ix_requester"),
    IndexModel([("position_id", ASC), ("created_at", DESC)], name="ix_position"),
    IndexModel([("config_version", ASC), ("context", ASC), ("created_at", DESC)], name="ix_config_eval"),
    IndexModel([("created_at", ASC)], name="ttl_created_at", expireAfterSeconds=180 * 24 * 3600),
]


# ----------------------------------------------------------------------
# DB §6.5 product_events (owner: analytics module)
# ----------------------------------------------------------------------
PRODUCT_EVENTS_VALIDATOR = validator(
    required=["_id", "name", "actor_pseudonym", "properties", "source", "is_demo", "created_at"],
    properties={
        "_id": UUID,
        "name": string(3, 60, r"^[a-z][a-z_]+$"),
        "actor_pseudonym": string(64, 64, r"^[0-9a-f]{64}$", nullable=True),
        "properties": {"bsonType": "object", "maxProperties": 30},
        "source": enum("API", "WORKER", "WEB"),
        "is_demo": BOOL,
        "created_at": DATE,
    },
)
PRODUCT_EVENTS_INDEXES = [
    IndexModel([("name", ASC), ("created_at", ASC)], name="ix_name_time"),            # daily rollup
    IndexModel([("actor_pseudonym", ASC), ("created_at", ASC)], name="ix_actor_time"),  # funnels
    IndexModel([("created_at", ASC)], name="ttl_created_at", expireAfterSeconds=180 * 24 * 3600),
]


# ----------------------------------------------------------------------
# DB §6.6 daily_metrics (owner: analytics module)
# ----------------------------------------------------------------------
COUNT = int_range(0, 10_000_000_000)
RATE = number_range(0, 1, nullable=True)            # null when the denominator is 0
SECONDS = number_range(0, 10_000_000, nullable=True)

DAILY_METRICS_VALIDATOR = validator(
    required=["_id", "date", "includes_demo", "metrics", "counts", "schema_version", "generated_at"],
    properties={
        "_id": string(10, 10, r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"),
        "date": DATE,                                 # 00:00 IST of that day, stored in UTC
        "includes_demo": BOOL,
        "metrics": obj(required=[], properties={
            "worker_activation_rate": RATE,
            "valid_job_publication_rate": RATE,
            "search_to_response_rate": RATE,
            "median_time_to_suitable_candidate_s": SECONDS,
            "position_fill_rate": RATE,
            "instant_median_response_s": SECONDS,
            "completion_rate": RATE,
            "review_participation_rate": RATE,
            "repeat_hiring_rate": RATE,
            "new_worker_exposure_share": RATE,
            "median_report_resolution_s": SECONDS,
            "api_success_rate": RATE,
        }),
        "counts": {"bsonType": "object", "maxProperties": 50,
                   "additionalProperties": COUNT},     # raw numerators/denominators, e.g. jobs_published
        "schema_version": int_range(1, 100),
        "generated_at": DATE,
    },
)
DAILY_METRICS_INDEXES = [IndexModel([("date", DESC)], name="ix_date")]


# ----------------------------------------------------------------------
# DB §6.7 api_request_stats (owner: analytics module)
# ----------------------------------------------------------------------
LATENCY_KEYS = ["lt50", "lt100", "lt250", "lt500", "lt1000", "lt2500", "ge2500"]

API_REQUEST_STATS_VALIDATOR = validator(
    required=["_id", "minute", "route_class", "status_class", "count"],
    properties={
        "_id": string(10, 120),
        "minute": DATE,
        "route_class": enum("auth", "search", "jobs.query", "jobs.command", "hiring.query", "hiring.command",
                            "profile", "reviews", "media", "voice", "notifications", "privacy", "admin", "other"),
        "status_class": enum("2xx", "3xx", "4xx", "5xx"),
        "count": int_range(0, 10_000_000_000),
        "latency": obj(required=[], properties={k: int_range(0, 10_000_000_000) for k in LATENCY_KEYS}),
    },
)
API_REQUEST_STATS_INDEXES = [
    IndexModel([("route_class", ASC), ("minute", DESC)], name="ix_route_minute"),
    IndexModel([("minute", ASC)], name="ttl_minute", expireAfterSeconds=30 * 24 * 3600),
]



# ----------------------------------------------------------------------
# DB §6.8 _migrations (bookkeeping for migrate.py; not used by the app)
# ----------------------------------------------------------------------
MIGRATIONS_VALIDATOR = validator(
    required=["_id", "checksum", "applied_at", "duration_ms"],
    properties={"_id": string(4, 120, r"^m[0-9]{4}_[a-z0-9_]+$"),
                "checksum": string(64, 64, r"^[0-9a-f]{64}$"),
                "applied_at": DATE,
                "duration_ms": int_range(0, 86_400_000)},
)


# ----------------------------------------------------------------------
# DB §6.9 registry: collection name -> (validator, indexes)
# ----------------------------------------------------------------------
COLLECTIONS: dict[str, tuple[dict, list[IndexModel]]] = {
    "notifications":            (NOTIFICATIONS_VALIDATOR,            NOTIFICATIONS_INDEXES),
    "notification_preferences": (NOTIFICATION_PREFERENCES_VALIDATOR, NOTIFICATION_PREFERENCES_INDEXES),
    "voice_extractions":        (VOICE_EXTRACTIONS_VALIDATOR,        VOICE_EXTRACTIONS_INDEXES),
    "match_events":             (MATCH_EVENTS_VALIDATOR,             MATCH_EVENTS_INDEXES),
    "product_events":           (PRODUCT_EVENTS_VALIDATOR,           PRODUCT_EVENTS_INDEXES),
    "daily_metrics":            (DAILY_METRICS_VALIDATOR,            DAILY_METRICS_INDEXES),
    "api_request_stats":        (API_REQUEST_STATS_VALIDATOR,        API_REQUEST_STATS_INDEXES),
}
