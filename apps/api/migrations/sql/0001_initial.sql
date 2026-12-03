-- PostgreSQL schema for Workly, copied verbatim from Database Design v1.0 §5.2–§5.12.
-- Executed by migrations/versions/0001_initial.py. Do not edit after it has been applied:
-- add a new Alembic migration instead.

CREATE EXTENSION IF NOT EXISTS postgis;     -- geography(Point,4326), ST_DWithin, ST_Distance
CREATE EXTENSION IF NOT EXISTS pg_trgm;     -- fuzzy locality-name search (gin_trgm_ops)
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- EXCLUDE constraint mixing "=" and "&&" (unavailable ranges)

-- One row per person. Marketplace capabilities and admin roles hang off this row.
CREATE TABLE users (
  id                 UUID PRIMARY KEY,
  phone_e164         TEXT UNIQUE,                 -- NULL after deletion/anonymisation
  phone_hash         BYTEA NOT NULL UNIQUE,       -- HMAC-SHA256(PHONE_PEPPER, e164); lookups + rate limits
  display_name       TEXT CHECK (char_length(display_name) BETWEEN 2 AND 60),
  locale             TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en','hi')),
  status             TEXT NOT NULL DEFAULT 'ACTIVE'
                     CHECK (status IN ('ACTIVE','SUSPENDED','DEACTIVATED','PENDING_DELETION','DELETED')),
  status_reason      TEXT,                        -- [NEW] safe reason code for SUSPENDED/DEACTIVATED (ADM-002)
  phone_verified_at  TIMESTAMPTZ,
  is_demo            BOOLEAN NOT NULL DEFAULT false,
  version            INTEGER NOT NULL DEFAULT 1,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT phone_present_unless_deleted
    CHECK (status = 'DELETED' OR phone_e164 IS NOT NULL)   -- [NEW] only deletion clears the phone
);
CREATE INDEX ix_users_status ON users(status) WHERE status <> 'ACTIVE';   -- admin filters

-- Marketplace roles (Spec §5.1). A user may hold both.
CREATE TABLE user_capabilities (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capability  TEXT NOT NULL CHECK (capability IN ('WORKER','DEMAND')),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, capability)
);

-- Admin roles are separate from marketplace capabilities and keep their full history.
CREATE TABLE admin_role_grants (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id),
  role        TEXT NOT NULL CHECK (role IN ('SUPPORT','MODERATOR','VERIFICATION_REVIEWER',
                                            'ANALYST','TECH_ADMIN','SUPER_ADMIN')),
  granted_by  UUID REFERENCES users(id),          -- [CHANGED] NULL only for the CLI-bootstrapped first super admin (SAD §19.15)
  reason      TEXT NOT NULL CHECK (char_length(reason) BETWEEN 5 AND 300),
  revoked_at  TIMESTAMPTZ,
  revoked_by  UUID REFERENCES users(id),
  revoke_reason TEXT,                              -- [NEW] ADM-007: sensitive actions need a reason
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT revoke_fields_together CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);
CREATE UNIQUE INDEX uq_active_admin_role ON admin_role_grants(user_id, role) WHERE revoked_at IS NULL;

-- OTP challenges. Only hashes are stored; rows are deleted 24 h after expiry/consumption.
CREATE TABLE otp_challenges (
  id            UUID PRIMARY KEY,
  phone_hash    BYTEA NOT NULL,
  code_hash     BYTEA NOT NULL,                   -- HMAC-SHA256(OTP_PEPPER, challenge_id || code)
  purpose       TEXT NOT NULL CHECK (purpose IN ('SIGN_IN','REAUTH')),
  expires_at    TIMESTAMPTZ NOT NULL,             -- created_at + 5 min
  attempts      SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at   TIMESTAMPTZ,
  ip_hash       BYTEA,                            -- abuse limits only, not identity
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_otp_phone_created ON otp_challenges(phone_hash, created_at DESC);
CREATE INDEX ix_otp_purge ON otp_challenges(expires_at);                      -- [NEW] purge job

-- Refresh-token sessions with rotation and reuse detection (SAD §13.13).
CREATE TABLE auth_sessions (
  id              UUID PRIMARY KEY,               -- the JWT "sid" claim
  user_id         UUID NOT NULL REFERENCES users(id),
  current_hash    BYTEA NOT NULL,                 -- SHA-256 of current refresh secret
  previous_hash   BYTEA,                          -- reuse detection
  rotated_at      TIMESTAMPTZ,
  user_agent      TEXT CHECK (char_length(user_agent) <= 200),
  last_used_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  absolute_expiry TIMESTAMPTZ NOT NULL,           -- created_at + 30 days
  recent_auth_at  TIMESTAMPTZ NOT NULL,           -- last OTP verification on this session
  revoked_at      TIMESTAMPTZ,
  revoked_reason  TEXT CHECK (revoked_reason IN ('SIGN_OUT','ROTATION_REUSE','ADMIN','ACCOUNT_SUSPENDED',
                                                 'ACCOUNT_DELETED','REVOKE_ALL','EXPIRED')),  -- [CHANGED] coded
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_sessions_user_active ON auth_sessions(user_id) WHERE revoked_at IS NULL;
CREATE INDEX ix_sessions_purge ON auth_sessions(absolute_expiry);              -- [NEW] purge job

CREATE TABLE trades (
  code        TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]{2,40}$'),  -- 'plumber', 'electrician', ...
  label_en    TEXT NOT NULL,
  label_hi    TEXT NOT NULL,
  synonyms    TEXT[] NOT NULL DEFAULT '{}',       -- 'mistri','raj mistri' -> mason (voice + search)
  sort_order  SMALLINT NOT NULL DEFAULT 0,        -- [NEW] stable UI ordering
  is_active   BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX ix_trades_synonyms ON trades USING gin(synonyms);                 -- [NEW] synonym lookup

CREATE TABLE skills (
  code        TEXT PRIMARY KEY CHECK (code ~ '^[a-z_]{2,40}$'),  -- 'pipe_repair', 'wiring', ...
  trade_code  TEXT NOT NULL REFERENCES trades(code),
  label_en    TEXT NOT NULL,
  label_hi    TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT true       -- [NEW] retire a skill without breaking old rows
);
CREATE INDEX ix_skills_trade ON skills(trade_code);

CREATE TABLE localities (
  id           UUID PRIMARY KEY,
  name_en      TEXT NOT NULL,                     -- 'Sector 14, Gurugram'
  name_hi      TEXT NOT NULL,
  city         TEXT NOT NULL,
  state        TEXT NOT NULL,
  centroid     geography(Point,4326) NOT NULL,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (name_en, city)                          -- [NEW] natural key for idempotent seeds
);
CREATE INDEX ix_localities_centroid  ON localities USING gist(centroid);
CREATE INDEX ix_localities_name_trgm ON localities USING gin (name_en gin_trgm_ops);
CREATE INDEX ix_localities_name_hi_trgm ON localities USING gin (name_hi gin_trgm_ops);  -- [NEW] Hindi search

CREATE TABLE media_objects (
  id            UUID PRIMARY KEY,
  owner_id      UUID NOT NULL REFERENCES users(id),
  kind          TEXT NOT NULL CHECK (kind IN ('PROFILE_PHOTO','PORTFOLIO','JOB_PHOTO','VOICE_AUDIO',
                                              'PRIVACY_EXPORT')),   -- [CHANGED] export file (SAD §17.7, §20.12)
  object_key    TEXT NOT NULL UNIQUE,             -- '{kind}/{uuid}' opaque, contains no user data
  content_type  TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),   -- 5 MB cap (SAD §19.14)
  state         TEXT NOT NULL DEFAULT 'PENDING_UPLOAD'
                CHECK (state IN ('PENDING_UPLOAD','PROCESSING','READY','REJECTED','DELETED')),
  scan_state    TEXT NOT NULL DEFAULT 'NOT_SCANNED'
                CHECK (scan_state IN ('NOT_SCANNED','CLEAN','INFECTED')),   -- [NEW] SAD §19.14 / A-15
  rejection_code TEXT,                            -- [NEW] 'UNSUPPORTED_TYPE', 'TOO_LARGE', 'DECODE_FAILED'
  width_px      INTEGER CHECK (width_px > 0),
  height_px     INTEGER CHECK (height_px > 0),
  duration_ms   INTEGER CHECK (duration_ms BETWEEN 1 AND 90000),   -- voice max 90 s
  thumb_key     TEXT,                             -- [NEW] 320 px thumbnail object key for portfolio
  delete_after  TIMESTAMPTZ,                      -- retention (voice: short; export: 7 days)
  deleted_at    TIMESTAMPTZ,                      -- [NEW] when the storage object was removed
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT voice_size CHECK (kind <> 'VOICE_AUDIO' OR size_bytes <= 2097152)   -- 2 MB (SAD §19.14)
);
CREATE INDEX ix_media_owner_kind ON media_objects(owner_id, kind);
CREATE INDEX ix_media_delete_due ON media_objects(delete_after)
  WHERE delete_after IS NOT NULL AND state <> 'DELETED';                         -- media.purge_expired

CREATE TABLE worker_profiles (
  id                 UUID PRIMARY KEY,
  user_id            UUID NOT NULL UNIQUE REFERENCES users(id),     -- one profile per user
  display_name       TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  bio                TEXT CHECK (char_length(bio) <= 500),
  photo_media_id     UUID REFERENCES media_objects(id),
  locality_id        UUID NOT NULL REFERENCES localities(id),       -- public, approximate
  base_location      geography(Point,4326) NOT NULL,               -- protected, never returned publicly
  display_location   geography(Point,4326) NOT NULL,               -- snapped to ~500 m grid (SAD §20.11)
  location_precision TEXT NOT NULL DEFAULT 'LOCALITY'
                     CHECK (location_precision IN ('DEVICE','LOCALITY')),  -- [NEW] LOCATION_MATCHING withdrawn => LOCALITY
  service_radius_km  NUMERIC(4,1) NOT NULL CHECK (service_radius_km BETWEEN 1 AND 50),
  publication_state  TEXT NOT NULL DEFAULT 'DRAFT'
                     CHECK (publication_state IN ('DRAFT','PUBLISHED','PAUSED','SUSPENDED')),
  state_before_suspension TEXT,                    -- [NEW] restore target after admin suspension
  published_at       TIMESTAMPTZ,
  preferences        JSONB NOT NULL DEFAULT '{}',  -- food/accommodation/transport/shift/duration (PROF-013), shape in 5.5.1
  source             TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','VOICE_ASSISTED')),
  voice_extraction_id UUID,                        -- [NEW] cross-store ref to MongoDB voice_extractions._id (no FK)
  version            INTEGER NOT NULL DEFAULT 1,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT published_has_date CHECK (publication_state <> 'PUBLISHED' OR published_at IS NOT NULL)
);
-- Partial GiST index: only published profiles are ever searched (SAD §15.9).
CREATE INDEX ix_worker_base_loc ON worker_profiles USING gist(base_location)
  WHERE publication_state = 'PUBLISHED';
CREATE INDEX ix_worker_locality ON worker_profiles(locality_id) WHERE publication_state = 'PUBLISHED';

CREATE TABLE worker_trades (
  worker_id              UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  trade_code             TEXT NOT NULL REFERENCES trades(code),
  is_primary             BOOLEAN NOT NULL DEFAULT false,
  experience_years       SMALLINT NOT NULL CHECK (experience_years BETWEEN 0 AND 60),
  skill_level            TEXT CHECK (skill_level IN ('HELPER','SEMI_SKILLED','SKILLED','EXPERT')),
  expected_daily_paise   BIGINT CHECK (expected_daily_paise >= 0),
  expected_monthly_paise BIGINT CHECK (expected_monthly_paise >= 0),
  expected_hourly_paise  BIGINT CHECK (expected_hourly_paise >= 0),   -- [NEW] position pay_unit 'HOUR' needs a comparable expectation
  wage_negotiable        BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (worker_id, trade_code)
);
CREATE UNIQUE INDEX uq_one_primary_trade ON worker_trades(worker_id) WHERE is_primary;
CREATE INDEX ix_worker_trades_trade ON worker_trades(trade_code, worker_id);

CREATE TABLE worker_skills (
  worker_id   UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  skill_code  TEXT NOT NULL REFERENCES skills(code),
  PRIMARY KEY (worker_id, skill_code)
);

-- One row per worker: available-now and the weekly schedule (PROF-011, PROF-012).
CREATE TABLE worker_availability (
  worker_id            UUID PRIMARY KEY REFERENCES worker_profiles(id) ON DELETE CASCADE,
  available_now_until  TIMESTAMPTZ,              -- NULL = not available now; expires automatically (SRCH-008)
  weekly_schedule      JSONB NOT NULL DEFAULT '{}',   -- {"mon":[["09:00","18:00"]], ...} IST, shape in 5.5.2
  status_note          TEXT CHECK (char_length(status_note) <= 120),
  version              INTEGER NOT NULL DEFAULT 1,     -- [NEW] concurrent dashboard edits
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_avail_now ON worker_availability(available_now_until)
  WHERE available_now_until IS NOT NULL;

-- Future date ranges when the worker is available or busy. Ranges for one worker cannot overlap.
CREATE TABLE worker_unavailable_ranges (
  id          UUID PRIMARY KEY,
  worker_id   UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('AVAILABLE','UNAVAILABLE')),
  during      TSTZRANGE NOT NULL CHECK (NOT isempty(during)),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  EXCLUDE USING gist (worker_id WITH =, during WITH &&)
);

-- [NEW] Self-declared prior work that has no photo (PROF-007). Always labelled self-declared (PROF-010).
CREATE TABLE worker_work_history (
  id             UUID PRIMARY KEY,
  worker_id      UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  trade_code     TEXT NOT NULL REFERENCES trades(code),
  title          TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 100),     -- 'Bathroom tiling, 2 flats'
  description    TEXT CHECK (char_length(description) <= 300),
  employer_label TEXT CHECK (char_length(employer_label) <= 60),                  -- free text, not verified
  start_year     SMALLINT CHECK (start_year BETWEEN 1970 AND 2100),
  end_year       SMALLINT CHECK (end_year BETWEEN 1970 AND 2100),
  moderation_state TEXT NOT NULL DEFAULT 'VISIBLE' CHECK (moderation_state IN ('VISIBLE','HIDDEN','REMOVED')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT years_order CHECK (end_year IS NULL OR start_year IS NULL OR end_year >= start_year)
);
CREATE INDEX ix_work_history_worker ON worker_work_history(worker_id);

CREATE TABLE demand_profiles (
  id             UUID PRIMARY KEY,
  user_id        UUID NOT NULL UNIQUE REFERENCES users(id),
  display_name   TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  account_kind   TEXT NOT NULL DEFAULT 'HOUSEHOLD'
                 CHECK (account_kind IN ('HOUSEHOLD','CONTRACTOR','EMPLOYER')),   -- [NEW] Spec personas
  business_name  TEXT CHECK (char_length(business_name) <= 100),
  locality_id    UUID REFERENCES localities(id),
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
  id                   UUID PRIMARY KEY,
  owner_id             UUID NOT NULL REFERENCES users(id),
  demand_type          TEXT NOT NULL CHECK (demand_type IN ('INSTANT','PROJECT','EMPLOYMENT')),
  status               TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','OPEN',
                        'PARTIALLY_FILLED','FILLED','IN_PROGRESS','COMPLETED','CLOSED',
                        'CANCELLED','EXPIRED','SUSPENDED')),
  status_before_suspension TEXT,
  title                TEXT NOT NULL CHECK (char_length(title) BETWEEN 5 AND 100),     -- [NEW] current-revision copy for lists
  current_revision_id  UUID,                      -- FK added after job_revisions exists
  locality_id          UUID NOT NULL REFERENCES localities(id),
  location             geography(Point,4326) NOT NULL,   -- protected exact point
  display_location     geography(Point,4326) NOT NULL,   -- snapped (SAD §20.11)
  address_line         TEXT CHECK (char_length(address_line) <= 200),   -- participants only, after confirmation
  search_radius_km     NUMERIC(4,1) NOT NULL DEFAULT 10 CHECK (search_radius_km BETWEEN 1 AND 50),
  start_at             TIMESTAMPTZ,
  end_at               TIMESTAMPTZ,              -- [NEW] start_at + duration; used for overlap checks (SAD §15.8)
  arrive_within_min    SMALLINT CHECK (arrive_within_min IN (30,60,120)),   -- INSTANT only
  duration_days        SMALLINT CHECK (duration_days BETWEEN 1 AND 365),    -- PROJECT
  employment_type      TEXT CHECK (employment_type IN ('FULL_TIME','PART_TIME','CONTRACT')),
  dispatch_status      TEXT CHECK (dispatch_status IN ('ACTIVE','FILLED','FALLBACK','CANCELLED')),  -- [NEW] INSTANT (SAD §13.7)
  cancel_reason        TEXT,
  published_at         TIMESTAMPTZ,
  expires_at           TIMESTAMPTZ,
  reposted_from_id     UUID REFERENCES jobs(id),
  is_demo              BOOLEAN NOT NULL DEFAULT false,
  version              INTEGER NOT NULL DEFAULT 1,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT instant_fields    CHECK (demand_type <> 'INSTANT'    OR arrive_within_min IS NOT NULL),
  CONSTRAINT project_fields    CHECK (demand_type <> 'PROJECT'    OR (duration_days > 0 AND start_at IS NOT NULL)),
  CONSTRAINT employment_fields CHECK (demand_type <> 'EMPLOYMENT' OR employment_type IS NOT NULL),
  CONSTRAINT dispatch_only_instant CHECK (dispatch_status IS NULL OR demand_type = 'INSTANT'),
  CONSTRAINT published_fields  CHECK (status = 'DRAFT' OR (published_at IS NOT NULL AND expires_at IS NOT NULL
                                                           AND current_revision_id IS NOT NULL)),
  CONSTRAINT end_after_start   CHECK (end_at IS NULL OR start_at IS NULL OR end_at > start_at)
);
CREATE INDEX ix_jobs_open_loc     ON jobs USING gist(location) WHERE status IN ('OPEN','PARTIALLY_FILLED');
CREATE INDEX ix_jobs_status_created ON jobs(status, created_at DESC);
CREATE INDEX ix_jobs_type_status  ON jobs(demand_type, status);
CREATE INDEX ix_jobs_owner        ON jobs(owner_id, created_at DESC);           -- owner dashboard + JOB-014 duplicate warning
CREATE INDEX ix_jobs_expiry       ON jobs(expires_at) WHERE status IN ('OPEN','PARTIALLY_FILLED');   -- jobs.expire_jobs

-- Immutable published versions of a job (JOB-008, JOB-009).
CREATE TABLE job_revisions (
  id                 UUID PRIMARY KEY,
  job_id             UUID NOT NULL REFERENCES jobs(id),
  revision_no        INTEGER NOT NULL CHECK (revision_no >= 1),
  content            JSONB NOT NULL,             -- full snapshot, shape in 5.7.1
  content_schema_version SMALLINT NOT NULL DEFAULT 1,   -- [NEW] SAD §14.6 "stored meaning"
  is_material_change BOOLEAN NOT NULL,
  change_summary     TEXT CHECK (char_length(change_summary) <= 300),   -- [NEW] shown to affected participants
  created_by         UUID NOT NULL REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, revision_no)
);
ALTER TABLE jobs ADD CONSTRAINT fk_jobs_current_revision
  FOREIGN KEY (current_revision_id) REFERENCES job_revisions(id);

CREATE TABLE job_positions (
  id                   UUID PRIMARY KEY,
  job_id               UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  trade_code           TEXT NOT NULL REFERENCES trades(code),
  required_skills      TEXT[] NOT NULL DEFAULT '{}',    -- skill codes; validated against skills in the app
  openings             SMALLINT NOT NULL CHECK (openings BETWEEN 1 AND 100),
  filled_count         SMALLINT NOT NULL DEFAULT 0,
  min_experience_years SMALLINT NOT NULL DEFAULT 0 CHECK (min_experience_years BETWEEN 0 AND 60),
  pay_paise            BIGINT NOT NULL CHECK (pay_paise > 0),
  pay_unit             TEXT NOT NULL CHECK (pay_unit IN ('HOUR','DAY','MONTH','JOB')),
  pay_negotiable       BOOLEAN NOT NULL DEFAULT false,
  benefits             JSONB NOT NULL DEFAULT '{}',     -- [NEW] food/accommodation/transport (JOB-004), same codes as 5.5.1
  status               TEXT NOT NULL DEFAULT 'OPEN'
                       CHECK (status IN ('OPEN','PARTIALLY_FILLED','FILLED','CLOSED')),
  version              INTEGER NOT NULL DEFAULT 1,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fill_bounds CHECK (filled_count >= 0 AND filled_count <= openings)   -- HIRE-007 last line of defence
);
CREATE INDEX ix_positions_job ON job_positions(job_id);
CREATE INDEX ix_positions_trade_open ON job_positions(trade_code) WHERE status IN ('OPEN','PARTIALLY_FILLED');

-- [NEW] Job photographs (JOB-012), max 4 per job (SAD §19.14), checked in the app.
CREATE TABLE job_media (
  job_id      UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  media_id    UUID NOT NULL UNIQUE REFERENCES media_objects(id),
  sort_order  SMALLINT NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 3),
  moderation_state TEXT NOT NULL DEFAULT 'VISIBLE' CHECK (moderation_state IN ('VISIBLE','HIDDEN','REMOVED')),
  PRIMARY KEY (job_id, media_id)
);

CREATE TABLE applications (
  id             UUID PRIMARY KEY,
  position_id    UUID NOT NULL REFERENCES job_positions(id),
  job_id         UUID NOT NULL REFERENCES jobs(id),
  worker_user_id UUID NOT NULL REFERENCES users(id),
  status         TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','SHORTLISTED','SELECTED',
                                                 'REJECTED','WITHDRAWN','EXPIRED')),
  message        TEXT CHECK (char_length(message) <= 300),
  rejection_code TEXT,                           -- [NEW] optional safe feedback code (SAD §13.9)
  match_event_id UUID,                           -- cross-store ref to MongoDB match_events._id (no FK)
  match_score    NUMERIC(4,1),                   -- [NEW] score at apply time, so the ranking survives match_events TTL
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_active_application ON applications(position_id, worker_user_id)
  WHERE status IN ('SUBMITTED','SHORTLISTED','SELECTED');
CREATE INDEX ix_applications_position ON applications(position_id, status, match_score DESC);   -- candidate screen
CREATE INDEX ix_applications_worker   ON applications(worker_user_id, created_at DESC);

-- Instant dispatch rounds (SAD §13.7).
CREATE TABLE dispatch_rounds (
  id           UUID PRIMARY KEY,
  job_id       UUID NOT NULL REFERENCES jobs(id),
  round_no     SMALLINT NOT NULL CHECK (round_no IN (1,2)),
  radius_km    NUMERIC(4,1) NOT NULL CHECK (radius_km > 0),
  status       TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FILLED','TIMED_OUT','CANCELLED')),
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, round_no)
);

CREATE TABLE offers (
  id                UUID PRIMARY KEY,
  position_id       UUID NOT NULL REFERENCES job_positions(id),
  job_id            UUID NOT NULL REFERENCES jobs(id),
  worker_user_id    UUID NOT NULL REFERENCES users(id),
  sent_by           UUID REFERENCES users(id),   -- NULL when sent by dispatch
  dispatch_round_id UUID REFERENCES dispatch_rounds(id),
  repeat_of_assignment_id UUID,                  -- [NEW] "Invite again" source (HIRE-015); FK added below
  status            TEXT NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT','ACCEPTED','DECLINED','CANCELLED','EXPIRED')),
  cancel_reason     TEXT,                        -- [NEW] 'FILLED','OWNER_CANCELLED','JOB_CANCELLED'
  expires_at        TIMESTAMPTZ NOT NULL,
  responded_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sender_or_dispatch CHECK ((sent_by IS NULL) <> (dispatch_round_id IS NULL))   -- [NEW] exactly one origin
);
CREATE UNIQUE INDEX uq_open_offer ON offers(position_id, worker_user_id) WHERE status = 'SENT';
CREATE INDEX ix_offers_worker ON offers(worker_user_id, status, expires_at);
CREATE INDEX ix_offers_round  ON offers(dispatch_round_id) WHERE dispatch_round_id IS NOT NULL;
CREATE INDEX ix_offers_expiry ON offers(expires_at) WHERE status = 'SENT';                       -- hiring.expire_offers

CREATE TABLE assignments (
  id                 UUID PRIMARY KEY,
  position_id        UUID NOT NULL REFERENCES job_positions(id),
  job_id             UUID NOT NULL REFERENCES jobs(id),
  terms_revision_id  UUID NOT NULL REFERENCES job_revisions(id),   -- JOB-009 accepted terms
  worker_user_id     UUID NOT NULL REFERENCES users(id),
  demand_user_id     UUID NOT NULL REFERENCES users(id),
  origin             TEXT NOT NULL CHECK (origin IN ('APPLICATION','OFFER','DISPATCH')),
  application_id     UUID REFERENCES applications(id),
  offer_id           UUID REFERENCES offers(id),
  status             TEXT NOT NULL CHECK (status IN ('PENDING_CONFIRMATION','CONFIRMED',
                      'IN_PROGRESS','COMPLETION_PENDING','COMPLETED','CANCELLED','DISPUTED','NO_SHOW_REVIEW')),
  confirm_by         TIMESTAMPTZ,
  started_at         TIMESTAMPTZ,                -- [NEW]
  completion_initiated_by UUID REFERENCES users(id),
  completion_initiated_at TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  cancelled_by       UUID REFERENCES users(id),  -- [NEW] NULL = system
  cancel_reason      TEXT CHECK (cancel_reason IN ('SCHEDULE_CONFLICT','FOUND_OTHER_WORK','FOUND_OTHER_WORKER',
                      'JOB_NO_LONGER_NEEDED','TERMS_CHANGED','SAFETY_CONCERN','OTHER',
                      'CONFIRMATION_TIMEOUT','JOB_CANCELLED','ADMIN_RESOLUTION')),   -- [CHANGED] coded (SAD §13.11)
  cancel_note        TEXT CHECK (char_length(cancel_note) <= 300),
  is_late_cancellation BOOLEAN NOT NULL DEFAULT false,   -- [NEW] < 24 h before start or IN_PROGRESS (SAD §13.11)
  is_repeat_hire     BOOLEAN NOT NULL DEFAULT false,
  version            INTEGER NOT NULL DEFAULT 1,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT different_parties CHECK (worker_user_id <> demand_user_id),
  CONSTRAINT origin_ref CHECK (
       (origin = 'APPLICATION' AND application_id IS NOT NULL)
    OR (origin IN ('OFFER','DISPATCH') AND offer_id IS NOT NULL)),            -- [NEW]
  CONSTRAINT pending_has_deadline CHECK (status <> 'PENDING_CONFIRMATION' OR confirm_by IS NOT NULL),
  CONSTRAINT completed_has_time   CHECK (status <> 'COMPLETED' OR completed_at IS NOT NULL)
);
CREATE INDEX ix_assign_worker  ON assignments(worker_user_id, status);
CREATE INDEX ix_assign_demand  ON assignments(demand_user_id, status);
CREATE INDEX ix_assign_job     ON assignments(job_id);
CREATE INDEX ix_assign_confirm_by ON assignments(confirm_by) WHERE status = 'PENDING_CONFIRMATION';
CREATE INDEX ix_assign_completion ON assignments(completion_initiated_at) WHERE status = 'COMPLETION_PENDING';
CREATE UNIQUE INDEX uq_live_assignment ON assignments(position_id, worker_user_id)
  WHERE status <> 'CANCELLED';                   -- one live assignment per worker per position

ALTER TABLE offers ADD CONSTRAINT fk_offers_repeat
  FOREIGN KEY (repeat_of_assignment_id) REFERENCES assignments(id);

-- Append-only history of every assignment state change (HIRE-014).
CREATE TABLE assignment_events (
  id            UUID PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES assignments(id),
  actor_id      UUID REFERENCES users(id),       -- NULL = system/scheduler
  actor_kind    TEXT NOT NULL CHECK (actor_kind IN ('WORKER','DEMAND','ADMIN','SYSTEM')),   -- [NEW]
  from_status   TEXT,
  to_status     TEXT NOT NULL,
  reason_code   TEXT,
  note          TEXT CHECK (char_length(note) <= 300),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_assignment_events_assignment ON assignment_events(assignment_id, created_at);

CREATE TABLE portfolio_items (
  id                UUID PRIMARY KEY,
  worker_id         UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  media_id          UUID NOT NULL UNIQUE REFERENCES media_objects(id),
  trade_code        TEXT REFERENCES trades(code),
  caption           TEXT CHECK (char_length(caption) <= 200),
  source            TEXT NOT NULL CHECK (source IN ('SELF_DECLARED','PLATFORM_ASSIGNMENT')),   -- PROF-010 label
  assignment_id     UUID REFERENCES assignments(id),
  sort_order        SMALLINT NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 11),          -- max 12 items
  moderation_state  TEXT NOT NULL DEFAULT 'VISIBLE' CHECK (moderation_state IN ('VISIBLE','HIDDEN','REMOVED')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT platform_needs_assignment CHECK (source <> 'PLATFORM_ASSIGNMENT' OR assignment_id IS NOT NULL)  -- [NEW]
);
CREATE INDEX ix_portfolio_worker ON portfolio_items(worker_id, sort_order);

CREATE TABLE match_configs (
  version        TEXT PRIMARY KEY CHECK (version ~ '^mc-[0-9]{4}-[0-9]{2}-v[0-9]+$'),   -- 'mc-2026-12-v1'
  config         JSONB NOT NULL,                -- weights, normalisation, prior (SAD §15.13)
  is_active      BOOLEAN NOT NULL DEFAULT false, -- [NEW] makes "exactly one active" a constraint
  activated_at   TIMESTAMPTZ,
  activated_by   UUID REFERENCES users(id),     -- [NEW]
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_one_active_match_config ON match_configs((true)) WHERE is_active;

CREATE TABLE verification_records (
  id              UUID PRIMARY KEY,
  subject_user_id UUID NOT NULL REFERENCES users(id),
  kind            TEXT NOT NULL CHECK (kind IN ('PHONE','IDENTITY','ADDRESS','SKILL','WORK_HISTORY','BACKGROUND')),
  status          TEXT NOT NULL CHECK (status IN ('NOT_STARTED','PENDING','VERIFIED','REJECTED','EXPIRED','REVOKED')),
  evidence_type   TEXT,                          -- 'OTP','MOCK_AADHAAR','SELF_DECLARED','MOCK_ITI_CERT', ...
  is_mock         BOOLEAN NOT NULL,
  reviewer_id     UUID REFERENCES users(id),
  decision_reason TEXT,                          -- [NEW] TRUST-006 / ADM-007
  decided_at      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  version         INTEGER NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mvp_mock_only CHECK (kind IN ('PHONE','WORK_HISTORY') OR is_mock = true),   -- TRUST-002
  CONSTRAINT no_background CHECK (kind <> 'BACKGROUND' OR status = 'NOT_STARTED')        -- TRUST-005
);
CREATE UNIQUE INDEX uq_verification_kind ON verification_records(subject_user_id, kind);
CREATE INDEX ix_verification_queue ON verification_records(status, created_at) WHERE status = 'PENDING';

CREATE TABLE review_rights (
  id               UUID PRIMARY KEY,
  assignment_id    UUID NOT NULL REFERENCES assignments(id),
  reviewer_id      UUID NOT NULL REFERENCES users(id),
  subject_id       UUID NOT NULL REFERENCES users(id),
  direction        TEXT NOT NULL CHECK (direction IN ('DEMAND_REVIEWS_WORKER','WORKER_REVIEWS_DEMAND')),
  window_closes_at TIMESTAMPTZ NOT NULL,         -- completed_at + 7 days (REV-006)
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, reviewer_id),
  CONSTRAINT not_self CHECK (reviewer_id <> subject_id)
);
CREATE INDEX ix_review_rights_reviewer ON review_rights(reviewer_id, window_closes_at);

CREATE TABLE reviews (
  id              UUID PRIMARY KEY,
  review_right_id UUID NOT NULL UNIQUE REFERENCES review_rights(id),   -- one review per right (REV-001)
  assignment_id   UUID NOT NULL REFERENCES assignments(id),
  reviewer_id     UUID NOT NULL REFERENCES users(id),
  subject_id      UUID NOT NULL REFERENCES users(id),
  direction       TEXT NOT NULL CHECK (direction IN ('DEMAND_REVIEWS_WORKER','WORKER_REVIEWS_DEMAND')),
  overall_score   SMALLINT NOT NULL CHECK (overall_score BETWEEN 1 AND 5),
  comment         TEXT CHECK (char_length(comment) <= 500),
  status          TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','PUBLISHED','HIDDEN','REMOVED')),
  moderation_reason TEXT,                        -- [NEW]
  submitted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at    TIMESTAMPTZ,
  version         INTEGER NOT NULL DEFAULT 1,
  UNIQUE (assignment_id, reviewer_id)
);
CREATE INDEX ix_reviews_subject_pub ON reviews(subject_id, published_at DESC) WHERE status = 'PUBLISHED';
CREATE INDEX ix_reviews_assignment ON reviews(assignment_id);

CREATE TABLE review_scores (
  review_id   UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  dimension   TEXT NOT NULL CHECK (dimension IN ('quality','punctuality','behaviour',
                                                 'paid_on_time','fair_treatment','workplace_safety')),
  score       SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
  PRIMARY KEY (review_id, dimension)
);
-- Which dimensions belong to which direction is checked in reviews/domain.py (SAD §14.10).

CREATE TABLE review_responses (
  review_id   UUID PRIMARY KEY REFERENCES reviews(id),   -- one response per review (REV-010)
  author_id   UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
  status      TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED','HIDDEN','REMOVED')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rebuildable projection; never the source of truth (SAD §14.2).
CREATE TABLE reputation_aggregates (
  user_id                UUID NOT NULL REFERENCES users(id),
  as_role                TEXT NOT NULL CHECK (as_role IN ('WORKER','DEMAND')),
  published_review_count INTEGER NOT NULL DEFAULT 0 CHECK (published_review_count >= 0),
  average_score          NUMERIC(3,2) CHECK (average_score BETWEEN 1 AND 5),     -- display value
  smoothed_score         NUMERIC(3,2) NOT NULL CHECK (smoothed_score BETWEEN 1 AND 5),   -- ranking (SAD §15.8)
  dimension_averages     JSONB NOT NULL DEFAULT '{}',
  completed_assignments  INTEGER NOT NULL DEFAULT 0,
  repeat_hire_count      INTEGER NOT NULL DEFAULT 0,
  late_cancellation_count INTEGER NOT NULL DEFAULT 0,      -- [NEW] private count (SAD §13.11)
  reliability_flags      INTEGER NOT NULL DEFAULT 0,       -- public only after admin-confirmed pattern
  refreshed_at           TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, as_role)
);

CREATE TABLE blocks (
  blocker_id  UUID NOT NULL REFERENCES users(id),
  blocked_id  UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX ix_blocks_blocked ON blocks(blocked_id);   -- [NEW] reverse direction for "blocked either way"

CREATE TABLE reports (
  id             UUID PRIMARY KEY,
  reporter_id    UUID NOT NULL REFERENCES users(id),
  target_type    TEXT NOT NULL CHECK (target_type IN ('USER','JOB','ASSIGNMENT','REVIEW','REVIEW_RESPONSE','MEDIA')),
  target_id      UUID NOT NULL,                  -- polymorphic; existence checked in the app at creation
  subject_user_id UUID REFERENCES users(id),     -- [NEW] the user the report is about, resolved at creation
  category       TEXT NOT NULL CHECK (category IN ('FRAUD','HARASSMENT','UNSAFE_CONDITIONS','FAKE_JOB',
                  'NON_PAYMENT','MISCONDUCT','NO_SHOW','COMPLETION_DISPUTE','DISCRIMINATION',
                  'INAPPROPRIATE_CONTENT','PRIVACY','OTHER')),
  description    TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 1000),
  priority       SMALLINT NOT NULL DEFAULT 0,    -- [NEW] raised for UNSAFE_CONDITIONS (SAD §17.7)
  status         TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ASSIGNED','AWAITING_INFO','RESOLVED','DISMISSED')),
  assigned_to    UUID REFERENCES users(id),
  outcome        TEXT CHECK (outcome IN ('NO_ACTION','CONTENT_REMOVED','WARNING','JOB_SUSPENDED',
                  'ACCOUNT_SUSPENDED','VERIFICATION_REVOKED','UNRESOLVED')),   -- [CHANGED] coded (SAD §13.9)
  outcome_reason TEXT,
  respond_by     TIMESTAMPTZ,                    -- [NEW] no-show: accused responds within 48 h (SAD §13.11)
  resolved_at    TIMESTAMPTZ,
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT resolved_fields CHECK (status NOT IN ('RESOLVED','DISMISSED')
                                    OR (outcome IS NOT NULL AND outcome_reason IS NOT NULL AND resolved_at IS NOT NULL))
);
CREATE INDEX ix_reports_queue   ON reports(status, priority DESC, category, created_at);
CREATE INDEX ix_reports_target  ON reports(target_type, target_id);
CREATE INDEX ix_reports_subject ON reports(subject_user_id, created_at DESC);

-- Internal moderator notes. Never returned by any non-admin API (SAD §13.6).
CREATE TABLE report_notes (
  id          UUID PRIMARY KEY,
  report_id   UUID NOT NULL REFERENCES reports(id),
  author_id   UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_report_notes_report ON report_notes(report_id, created_at);

-- Append-only. The latest row per (user, purpose) is the current state.
CREATE TABLE consent_records (
  id             UUID PRIMARY KEY,
  user_id        UUID NOT NULL REFERENCES users(id),
  purpose        TEXT NOT NULL CHECK (purpose IN ('TERMS_PRIVACY','PROFILE_PUBLICATION','LOCATION_MATCHING',
                  'CONTACT_REVEAL','VOICE_PROCESSING','OPTIONAL_NOTIFICATIONS','MOCK_VERIFICATION_DEMO')),  -- [CHANGED] coded (SAD §20.9)
  notice_version TEXT NOT NULL,                 -- 'voice-v1'
  action         TEXT NOT NULL CHECK (action IN ('GRANT','WITHDRAW')),
  context        TEXT,                          -- 'onboarding.voice_step'
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_consent_latest ON consent_records(user_id, purpose, created_at DESC);

CREATE TABLE privacy_requests (
  id               UUID PRIMARY KEY,
  user_id          UUID NOT NULL REFERENCES users(id),
  kind             TEXT NOT NULL CHECK (kind IN ('ACCESS_EXPORT','CORRECTION','DELETION')),
  status           TEXT NOT NULL DEFAULT 'SUBMITTED'
                   CHECK (status IN ('SUBMITTED','VERIFIED','IN_PROGRESS','COMPLETED','REJECTED','CANCELLED')),  -- [CHANGED] SAD §13.9 + user cancel in grace
  details          JSONB NOT NULL DEFAULT '{}', -- CORRECTION: fields the user disputes
  scheduled_for    TIMESTAMPTZ,                 -- DELETION: grace end (+14 days)
  export_media_id  UUID REFERENCES media_objects(id),   -- [NEW] ACCESS_EXPORT result
  completed_at     TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_open_deletion ON privacy_requests(user_id)
  WHERE kind = 'DELETION' AND status IN ('SUBMITTED','VERIFIED','IN_PROGRESS');   -- [NEW] one open deletion

-- Append-only; the application role has no UPDATE/DELETE (SAD §19.9, ADM-010).
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY,
  actor_id        UUID,                         -- NULL = system; no FK so deleted users don't block retention
  actor_role      TEXT,
  action          TEXT NOT NULL,                -- 'review.hide', 'user.suspend', 'admin_role.grant'
  target_type     TEXT NOT NULL,
  target_id       UUID,
  reason          TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',  -- safe fields only
  correlation_id  TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_actor  ON audit_logs(actor_id, created_at DESC);
CREATE INDEX ix_audit_target ON audit_logs(target_type, target_id, created_at DESC);
CREATE INDEX ix_audit_action ON audit_logs(action, created_at DESC);
CREATE INDEX ix_audit_created ON audit_logs(created_at);   -- [NEW] monthly purge

-- Transactional outbox + job queue (SAD §10.8, ADR-016). Also the ONLY path for writes into MongoDB
-- that must not be lost (see §9).
CREATE TABLE background_jobs (
  id              UUID PRIMARY KEY,
  queue           TEXT NOT NULL DEFAULT 'default' CHECK (queue IN ('default','voice')),
  job_type        TEXT NOT NULL,
  payload         JSONB NOT NULL,
  payload_version SMALLINT NOT NULL DEFAULT 1,  -- [NEW] SAD §17.6 schema version
  status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','RETRY','SUCCEEDED','DEAD')),
  priority        SMALLINT NOT NULL DEFAULT 0,
  attempts        SMALLINT NOT NULL DEFAULT 0,
  max_attempts    SMALLINT NOT NULL DEFAULT 5,
  run_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_by       TEXT,
  locked_until    TIMESTAMPTZ,
  dedupe_key      TEXT,
  last_error_code TEXT,
  correlation_id  TEXT,
  started_at      TIMESTAMPTZ,
  finished_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_jobs_claim ON background_jobs(queue, priority DESC, run_at) WHERE status IN ('PENDING','RETRY');
CREATE INDEX ix_jobs_leases ON background_jobs(locked_until) WHERE status = 'RUNNING';
CREATE INDEX ix_jobs_finished ON background_jobs(finished_at) WHERE status IN ('SUCCEEDED','DEAD');
CREATE UNIQUE INDEX uq_jobs_dedupe ON background_jobs(job_type, dedupe_key)
  WHERE dedupe_key IS NOT NULL AND status IN ('PENDING','RETRY','RUNNING');

CREATE TABLE idempotency_records (
  user_id         UUID NOT NULL,
  key             TEXT NOT NULL CHECK (char_length(key) BETWEEN 8 AND 64),   -- client UUID
  operation       TEXT NOT NULL,                 -- 'applications.create'
  request_hash    BYTEA NOT NULL,                -- SHA-256 of canonical body + path params
  response_status SMALLINT,
  response_body   JSONB,
  resource_id     UUID,                          -- [NEW] SAD §14.5 "resulting resource reference"
  expires_at      TIMESTAMPTZ NOT NULL,          -- created_at + 24 h
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
CREATE INDEX ix_idem_expiry ON idempotency_records(expires_at);

CREATE TABLE rate_limit_counters (              -- stays in PostgreSQL (D-10)
  bucket_key    TEXT NOT NULL,                   -- 'otp_request:phone:<hash>'
  window_start  TIMESTAMPTZ NOT NULL,
  count         INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (bucket_key, window_start)
);
CREATE INDEX ix_ratelimit_window ON rate_limit_counters(window_start);
