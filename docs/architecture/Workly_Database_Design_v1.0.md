# Workly Database Design Document

| Item | Value |
|---|---|
| Document | Workly Database Design |
| Version | 1.0 (first full draft) |
| Date | 2 December 2026 |
| Companion of | `Workly_System_Architecture_Document_v0.2.md` (called **SAD** below) |
| Other sources | `Workly_Comprehensive_Documentation.md` (product spec, called **Spec**), Project-II report |
| Storage decision | **PostgreSQL 16 + PostGIS 3.4** (system of record) **together with MongoDB 8.0** (document, event and telemetry store) |
| Backend | FastAPI, Python 3.12 |

---

## Table of Contents

1. [Purpose and how to read this document](#1-purpose-and-how-to-read-this-document)
2. [Decisions made in this document](#2-decisions-made-in-this-document)
3. [Which data goes in which database](#3-which-data-goes-in-which-database)
4. [Conventions](#4-conventions)
5. [PostgreSQL schema (complete DDL)](#5-postgresql-schema-complete-ddl)
6. [MongoDB schema (collections, validators, indexes)](#6-mongodb-schema-collections-validators-indexes)
7. [Relationships](#7-relationships)
8. [Consistency, transactions and concurrency](#8-consistency-transactions-and-concurrency)
9. [Cross-store write patterns](#9-cross-store-write-patterns)
10. [Key queries](#10-key-queries)
11. [Retention and deletion](#11-retention-and-deletion)
12. [Access control (database users and roles)](#12-access-control-database-users-and-roles)
13. [Migrations and seed data](#13-migrations-and-seed-data)
14. [Data-access layer in FastAPI](#14-data-access-layer-in-fastapi)
15. [Operations: deployment, backup, health, failure modes](#15-operations-deployment-backup-health-failure-modes)
16. [Sample data](#16-sample-data)
17. [Changes this design requires in the SAD](#17-changes-this-design-requires-in-the-sad)
18. [Coverage checklists](#18-coverage-checklists)
19. [Open points](#19-open-points)

---

## 1. Purpose and how to read this document

This document is the single reference for how Workly stores data. A developer should be able to write the first Alembic migration, the MongoDB setup script and the repository classes from it without asking further questions.

It takes the reference schema in SAD §14.9 as its starting point, decides what moves to MongoDB, fills the gaps the SAD left open (for example `demand_profiles`, `report_notes`, `daily_metrics`, `notification_preferences`), and checks every entity, requirement and workflow off in §18.

**Reading order for implementers:** §3 (the split), §4 (conventions), then the section for the module you are building in §5 or §6, then §8–§9 for anything that writes to more than one table or store.

**Labels used in this document**

- **[SAD x.y]**: the rule comes from that section of the architecture document.
- **[NEW]**: this document adds it; it was not in the SAD. Each one is listed in §17 so the SAD can be updated.
- **[D-nn]**: a decision made in §2.

---

## 2. Decisions made in this document

| ID | Decision | Why |
|---|---|---|
| D-01 | PostgreSQL stays the **system of record** for every business fact: accounts, profiles, jobs, hiring, reviews, trust, consent, audit, the job queue. | These facts need multi-row transactions, foreign keys, row locks and PostGIS. SAD ADR-002, ADR-015 and ADR-016 already rely on them. Moving any of them to MongoDB would add complexity with no benefit. |
| D-02 | MongoDB holds **documents that are produced as a side effect, are high-volume or append-only, have a flexible or versioned shape, or expire on a timer**: notifications, notification preferences, voice extractions, match telemetry, product analytics events, daily metric rollups and per-minute API request stats. | These are naturally documents (nested arrays, provider-shaped JSON), are written far more often than they are joined, and mostly need automatic expiry, which MongoDB TTL indexes do with no cron code. Taking them out of PostgreSQL removes the busiest non-business write traffic from the transactional database. |
| D-03 | **No business transaction ever spans both databases.** A PostgreSQL transaction never waits on MongoDB. MongoDB writes happen either in a background-job handler that runs after the PostgreSQL commit, or as loss-tolerant telemetry. | Distributed transactions are the main source of complexity in a two-database design. With this rule, the existing outbox (`background_jobs`) gives at-least-once delivery to MongoDB, and unique keys in MongoDB make the handlers idempotent. |
| D-04 | Every MongoDB write is a **single-document** write. MongoDB multi-document transactions are not used. | Single-document writes are atomic in MongoDB. This lets the MVP run MongoDB as a single standalone server, with no replica set. |
| D-05 | Geospatial search stays in **PostGIS**. MongoDB stores no coordinates at all, so it has **no 2dsphere index**. | Candidate retrieval (SAD §15.9) joins location with trades, availability, reputation and blocks in one statement. Splitting that across stores would mean two queries and in-memory joins. Keeping coordinates out of MongoDB also keeps exact locations in one protected place (SAD §20.4, §20.11). |
| D-06 | IDs are **UUIDv7** in both stores. In MongoDB they are stored as BSON `Binary` subtype 4 (standard UUID), including `_id`. | One ID format across the system, so a PostgreSQL `UUID` can be used directly as a MongoDB reference (SAD ADR-017). |
| D-07 | MongoDB collections have **strict `$jsonSchema` validators** (`validationLevel: "strict"`, `validationAction: "error"`). | "Flexible" means the shape is allowed to change through a versioned migration, not that anything can be written. Validators catch bugs in the same way PostgreSQL `CHECK` constraints do. |
| D-08 | Python driver for MongoDB: **PyMongo's native async API (`AsyncMongoClient`)**, with Pydantic v2 models and hand-written repositories. No ODM. | Motor is deprecated in favour of the PyMongo async API. Hand-written repositories match how the SAD treats PostgreSQL (explicit queries, explicit projections, SAD ADR-007). |
| D-09 | PostgreSQL migrations: **Alembic** (unchanged). MongoDB migrations: a small in-repo runner that applies numbered Python scripts and records them in a `_migrations` collection (§13.2). | Both stores get reviewed, versioned, repeatable schema changes (SAD §14.8). |
| D-10 | Rate-limit counters, idempotency records and audit logs **stay in PostgreSQL**. | Rate limits protect OTP sign-in; if MongoDB were down, sign-in protection would fail. Idempotency records must commit in the same transaction as the business change. Audit records must commit in the same transaction as the admin action (SAD §14.2). |
| D-11 | Self-declared prior work without photos gets its own table `worker_work_history` **[NEW]**, and job photos get `job_media` **[NEW]**. | PROF-007 and JOB-012 had no home in SAD §14.9 (`portfolio_items` requires a photo, and jobs had no media link). |
| D-12 | Notifications are kept for **180 days**, then removed by a TTL index **[NEW default]**. | The SAD did not set notification retention. The data export (SAD §20.12) needs only the last 90 days. |

---

## 3. Which data goes in which database

### 3.1 The rule

> **If the data is a business fact that must change together with another business fact, it goes in PostgreSQL. If it is a document produced after the fact, a high-volume event, provider-shaped output, or data that simply expires, it goes in MongoDB.**

Ask these questions in order when adding new data later:

1. Must it commit atomically with any PostgreSQL row? → **PostgreSQL**.
2. Does a foreign key, a unique business rule, or a row lock depend on it? → **PostgreSQL**.
3. Is it used inside the candidate-retrieval query or any join on a hot path? → **PostgreSQL**.
4. Is it append-only, high-volume, nested or versioned in shape, or deleted on a timer? → **MongoDB**.
5. Still unsure? → **PostgreSQL**. Moving data out later is easier than merging it back.

### 3.2 Placement of every entity

| Module (SAD §9.5) | PostgreSQL tables | MongoDB collections |
|---|---|---|
| `identity` | `users`, `user_capabilities`, `admin_role_grants`, `otp_challenges`, `auth_sessions` | none |
| `catalog` | `trades`, `skills`, `localities` | none |
| `workers` | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `worker_unavailable_ranges`, `worker_work_history` [NEW], `portfolio_items` | none |
| `demand` | `demand_profiles` | none |
| `jobs` | `jobs`, `job_revisions`, `job_positions`, `job_media` [NEW] | none |
| `hiring` | `applications`, `dispatch_rounds`, `offers`, `assignments`, `assignment_events` | none |
| `matching` | `match_configs` | `match_events` |
| `verification` | `verification_records` | none |
| `reviews` | `review_rights`, `reviews`, `review_scores`, `review_responses`, `reputation_aggregates` | none |
| `safety` | `blocks`, `reports`, `report_notes` | none |
| `notifications` | none | `notifications`, `notification_preferences` |
| `privacy` | `consent_records`, `privacy_requests` | none |
| `audit` | `audit_logs` | none |
| `analytics` | none | `product_events`, `daily_metrics`, `api_request_stats` |
| `media` | `media_objects` | none |
| `voice` | none | `voice_extractions` |
| `jobsqueue` (infra) | `background_jobs` | none |
| `core` (infra) | `idempotency_records`, `rate_limit_counters` | `_migrations` (runner bookkeeping) |

**Totals:** 42 PostgreSQL tables, 7 MongoDB business collections plus `_migrations`.

### 3.3 Why each MongoDB collection is in MongoDB

| Collection | Previously (SAD §14.9) | Reason for MongoDB |
|---|---|---|
| `notifications` | PostgreSQL table | Written only by a background handler after commit; the payload (`data`) differs per template; the inbox is a simple per-user list; expires by TTL. |
| `notification_preferences` | Named in SAD §9.5, never defined | One small settings document per user, read with the inbox, shape will grow with new categories. |
| `voice_extractions` | PostgreSQL table with two JSONB columns | The body is provider-shaped, nested and versioned (`ProposedProfileFields`, SAD §18.10); status is updated by the voice worker; whole record expires 30 days after it is closed. |
| `match_events` | PostgreSQL table with JSONB `results` | Each event embeds up to 500 ranked results with six components each; append-only; 180-day TTL. |
| `product_events` | PostgreSQL table | Append-only analytics stream; free-form `properties`; 180-day TTL. |
| `daily_metrics` | Named in SAD §9.5, never defined | One rollup document per day, the set of metrics will change over the term. |
| `api_request_stats` | PostgreSQL table | Upserted on every API request (per minute bucket); pure telemetry; 30-day TTL. Moving it out stops every request from writing to PostgreSQL. |

---

## 4. Conventions

### 4.1 Shared by both stores

| Topic | Rule |
|---|---|
| IDs | UUIDv7 generated in Python (`uuid_utils.uuid7()` or `uuid6.uuid7()`), never sequential integers (SAD ADR-017). |
| Time | Always UTC. PostgreSQL `TIMESTAMPTZ`; MongoDB BSON `date` (PyMongo with `tz_aware=True`). Convert to IST only in the UI. |
| Money | Integer **paise** (`BIGINT` in PostgreSQL; `int`/`long` in MongoDB). Field names end in `_paise`. Never floats (SAD A-11). |
| Enumerations | Upper-case string codes (`'OPEN'`, `'INSTANT'`). PostgreSQL: `TEXT` + `CHECK (col IN (...))`. MongoDB: `enum` in the validator. Adding a value is a migration in either store. |
| Names | `snake_case` for tables, collections, columns and fields. Tables and collections are plural. Foreign keys are `<thing>_id`. Booleans start with `is_`/`has_`. |
| Demo data | `is_demo BOOLEAN` on `users` and `jobs` (SAD §14.9). MongoDB analytics documents carry `is_demo` when the actor is a demo user so reports can exclude them. |
| Personal data | Phone numbers live only in `users.phone_e164`. Exact coordinates live only in PostGIS columns. Neither is ever copied into MongoDB. |

### 4.2 PostgreSQL conventions

- Every table has `id UUID PRIMARY KEY` (unless the natural key is the primary key), `created_at TIMESTAMPTZ NOT NULL DEFAULT now()` and, if rows are edited, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()` (set by the ORM on update).
- Editable resources have `version INTEGER NOT NULL DEFAULT 1` for optimistic concurrency. Every update uses `WHERE id = :id AND version = :expected` and increments `version`; zero rows updated means `409 VERSION_CONFLICT`.
- Append-only tables (`assignment_events`, `consent_records`, `audit_logs`, `job_revisions`) have no `updated_at` and the application role has no `UPDATE`/`DELETE` on them (§12.1).
- Geography: `geography(Point, 4326)` with a GiST index. Stored as `(longitude, latitude)`.
- In the DDL in §5, `id`, `created_at` and `updated_at` are written out in full so the DDL can be copied into a migration.

### 4.3 MongoDB conventions

- `_id` is a UUIDv7 stored as `Binary` subtype 4, except where a natural key is better (`notification_preferences._id = user_id`, `daily_metrics._id = "YYYY-MM-DD"`, `api_request_stats._id = "<minute>|<route_class>|<status_class>"`).
- Client options: `uuidRepresentation="standard"`, `tz_aware=True`, `w="majority"` is not needed on a standalone server; use the default `w=1` with `journal=True`.
- Every collection has a `$jsonSchema` validator with `additionalProperties: false`, so a typo in a field name fails loudly.
- Every document has `created_at`. Documents that change have `updated_at`. Documents that expire have `expire_at` with a TTL index `expireAfterSeconds: 0` (expire exactly at that time), except pure time-series collections, which put the TTL on `created_at`.
- A document that is a schema-versioned payload carries `schema_version` (integer). Readers must handle every version that may still exist within the TTL window.
- References to PostgreSQL rows are UUID fields named like the PostgreSQL column (`user_id`, `position_id`). They are not enforced by the database; §9.4 explains how they stay correct.
- TTL deletion is approximate: MongoDB's TTL monitor runs about every 60 seconds and may lag under load. No business logic may depend on a document being gone at an exact time.

---

## 5. PostgreSQL schema (complete DDL)

This section is the schema the first Alembic migration (`0001_initial`) is written from. Tables are listed **in creation order**, so foreign keys always point at a table that already exists (this resolves the ordering note at the end of SAD §14.9). Changes from SAD §14.9 are marked `-- [NEW]` or `-- [CHANGED]` in the SQL.

### 5.1 Extensions

```sql
CREATE EXTENSION IF NOT EXISTS postgis;     -- geography(Point,4326), ST_DWithin, ST_Distance
CREATE EXTENSION IF NOT EXISTS pg_trgm;     -- fuzzy locality-name search (gin_trgm_ops)
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- EXCLUDE constraint mixing "=" and "&&" (unavailable ranges)
```

### 5.2 Identity and access (module `identity`)

```sql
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
```

### 5.3 Catalogue (module `catalog`)

```sql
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
```

### 5.4 Media (module `media`)

Created before profiles and jobs because they reference it.

```sql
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
```

### 5.5 Worker profile and availability (module `workers`)

```sql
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
```

`portfolio_items` belongs to this module but references `assignments`, so it is created in §5.8.

#### 5.5.1 `worker_profiles.preferences` JSONB shape (validated by Pydantic `WorkerPreferences`, `extra="forbid"`)

```json
{
  "food":           "REQUIRED | PREFERRED | NOT_NEEDED",
  "accommodation":  "REQUIRED | PREFERRED | NOT_NEEDED",
  "transport":      "REQUIRED | PREFERRED | NOT_NEEDED",
  "shift":          ["DAY", "NIGHT"],
  "min_duration_days": 1,
  "max_duration_days": 90
}
```

All keys optional. This stays JSONB (not separate columns) because it is never filtered on in SQL; it is shown on the profile and compared in Python.

#### 5.5.2 `worker_availability.weekly_schedule` JSONB shape (Pydantic `WeeklySchedule`)

```json
{ "mon": [["09:00","13:00"], ["14:00","18:00"]], "tue": [["09:00","18:00"]], "sun": [] }
```

Keys `mon`..`sun`, each a list of non-overlapping `[start, end]` pairs in IST, `HH:MM`, `start < end`. Used by the "available soon" rule (SAD §15.8, A-19).

### 5.6 Demand profile (module `demand`)

The SAD described this table in one sentence (§14.9). Full definition:

```sql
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
```

Public demand trust (TRUST-008: phone verified, completed hiring history, reviews, report outcomes) is assembled from `users.phone_verified_at`, `reputation_aggregates (as_role='DEMAND')` and resolved `reports`, not stored here.

### 5.7 Jobs and positions (module `jobs`)

```sql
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
```

Demand-type rules that a `CHECK` cannot express (Instant has exactly one position with `openings = 1`; Employment uses `pay_unit = 'MONTH'`; Project uses `DAY` or `JOB`) live in `jobs/domain.py::validate_for_publication` (SAD §14.9, QAS-08).

#### 5.7.1 `job_revisions.content` JSONB shape (Pydantic `JobRevisionContentV1`)

```json
{
  "title": "Fix leaking kitchen tap",
  "description": "Kitchen tap leaking since morning ...",
  "demand_type": "INSTANT",
  "schedule": { "start_at": "2026-12-02T10:30:00Z", "arrive_within_min": 60,
                "duration_days": null, "employment_type": null },
  "locality_id": "0193...",
  "positions": [
    { "position_id": "0193...", "trade_code": "plumber", "required_skills": ["pipe_repair","leak_fixing"],
      "openings": 1, "min_experience_years": 0, "pay_paise": 80000, "pay_unit": "DAY",
      "pay_negotiable": false, "benefits": {} }
  ],
  "expires_at": "2026-12-02T12:30:00Z"
}
```

The snapshot never contains the exact address or coordinates; those stay on `jobs` and are shown only to confirmed participants.

### 5.8 Hiring (module `hiring`) and portfolio

```sql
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
```

### 5.9 Matching configuration (module `matching`)

```sql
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
```

The telemetry table `match_events` is now the MongoDB collection in §6.4.

### 5.10 Trust: verification, reviews, safety (modules `verification`, `reviews`, `safety`)

```sql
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
```

### 5.11 Privacy and audit (modules `privacy`, `audit`)

```sql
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
```

### 5.12 Platform infrastructure (modules `jobsqueue`, `core`)

```sql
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
```

### 5.13 Tables removed from PostgreSQL compared with SAD §14.9

| SAD table | New home |
|---|---|
| `voice_extractions` | MongoDB `voice_extractions` (§6.3) |
| `notifications` | MongoDB `notifications` (§6.1) |
| `match_events` | MongoDB `match_events` (§6.4) |
| `product_events` | MongoDB `product_events` (§6.5) |
| `api_request_stats` | MongoDB `api_request_stats` (§6.7) |
| `daily_metrics` (named only) | MongoDB `daily_metrics` (§6.6) |
| `notification_preferences` (named only) | MongoDB `notification_preferences` (§6.2) |

---

## 6. MongoDB schema (collections, validators, indexes)

**Server:** MongoDB 8.0, single standalone `mongod` in the MVP (D-04). Database name `workly`.

Each collection below lists: purpose, owner module, fields, the validator, indexes, write pattern and a sample document. The validators and indexes are written as the Python the MongoDB migration `m0001_initial` runs (§13.2), so they can be copied directly.

**Notes on MongoDB's `$jsonSchema`** (they explain the shape of the code):

- MongoDB's `$jsonSchema` does not support `$ref` or `definitions`, so repeated sub-schemas are built with small Python helper functions.
- `bsonType: "binData"` is used for UUIDs. `"date"` is a BSON date. `"long"`/`"int"` are integers; PyMongo writes Python `int` as `int` if it fits in 32 bits and `long` otherwise, so integer fields accept both.
- `"number"` accepts any numeric BSON type (`int`, `long`, `double`, `decimal`).
- `additionalProperties: false` at the top level means `_id` must be listed in `properties`.

### 6.0 Shared helpers used by the validators

```python
# apps/api/app/infra/mongo/schema_helpers.py
"""Small builders for MongoDB $jsonSchema fragments.

MongoDB's $jsonSchema has no $ref, so these functions are the way we
reuse sub-schemas. Every fragment is a plain dict.
"""

UUID = {"bsonType": "binData"}                     # UUIDv7 stored as Binary subtype 4
UUID_OR_NULL = {"bsonType": ["binData", "null"]}
DATE = {"bsonType": "date"}
DATE_OR_NULL = {"bsonType": ["date", "null"]}
INT = {"bsonType": ["int", "long"]}
BOOL = {"bsonType": "bool"}


def string(min_len: int = 0, max_len: int = 1000, pattern: str | None = None, nullable: bool = False) -> dict:
    """A string with length limits and an optional regex pattern."""
    schema: dict = {"bsonType": ["string", "null"] if nullable else "string",
                    "minLength": min_len, "maxLength": max_len}
    if pattern:
        schema["pattern"] = pattern
    return schema


def enum(*values: str, nullable: bool = False) -> dict:
    """A string limited to the given codes (the MongoDB equivalent of CHECK (col IN (...)))."""
    allowed = list(values) + ([None] if nullable else [])
    return {"enum": allowed}


def int_range(lo: int, hi: int, nullable: bool = False) -> dict:
    """An integer between lo and hi inclusive."""
    types = ["int", "long"] + (["null"] if nullable else [])
    return {"bsonType": types, "minimum": lo, "maximum": hi}


def number_range(lo: float, hi: float, nullable: bool = False) -> dict:
    """Any number between lo and hi inclusive."""
    types = ["number"] + (["null"] if nullable else [])
    return {"bsonType": types, "minimum": lo, "maximum": hi}


def obj(required: list[str], properties: dict, additional: bool = False, nullable: bool = False) -> dict:
    """An object with fixed properties. additional=False rejects unknown keys.

    `required` is left out when empty: MongoDB follows JSON Schema draft 4, where
    `required` must be a non-empty array."""
    schema = {"bsonType": ["object", "null"] if nullable else "object",
              "properties": properties, "additionalProperties": additional}
    if required:
        schema["required"] = required
    return schema


def validator(required: list[str], properties: dict) -> dict:
    """Top-level collection validator: strict, no unknown fields."""
    return {"$jsonSchema": obj(required, properties)}
```

### 6.1 `notifications`

| | |
|---|---|
| Owner module | `notifications` |
| Replaces | SAD §14.9 `notifications` table |
| Written by | Only the `notifications.send` background-job handler (after the business transaction has committed in PostgreSQL) |
| Read by | `GET /notifications` (inbox), `GET /notifications/unread-count`, privacy export |
| Retention | 180 days (D-12) via TTL on `expire_at` |

**Fields**

| Field | Type | Required | Rules / meaning |
|---|---|:-:|---|
| `_id` | UUID | ✓ | UUIDv7 |
| `recipient_id` | UUID | ✓ | → PostgreSQL `users.id` |
| `template` | string | ✓ | `domain.event` code, e.g. `assignment.selected`; pattern `^[a-z_]+\.[a-z_]+$` |
| `category` | enum | ✓ | `TRANSACTIONAL` (always delivered) or `OPTIONAL` (needs `OPTIONAL_NOTIFICATIONS` consent and preference) |
| `data` | object | ✓ | IDs and safe display values only (no phone, no address, no coordinates); ≤ 20 keys |
| `link_path` | string | ✓ | In-app path, starts with `/`, ≤ 200 chars |
| `dedupe_key` | string | ✓ | Unique per recipient; makes the handler idempotent |
| `is_read` | bool | ✓ | `false` on insert |
| `read_at` | date / null | ✓ | Set when read |
| `source_job_id` | UUID | ✓ | → PostgreSQL `background_jobs.id` that produced it (tracing) |
| `is_demo` | bool | ✓ | Recipient is a demo user |
| `created_at` | date | ✓ | |
| `expire_at` | date | ✓ | `created_at + 180 days` |

**Validator and indexes**

```python
from pymongo import ASCENDING as ASC, DESCENDING as DESC, IndexModel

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
```

**Write pattern (idempotent insert)**

```python
async def insert_notification(db, doc: dict) -> None:
    """Insert one notification. A duplicate (same recipient + dedupe_key) means an earlier
    attempt already succeeded, so it is treated as success, not an error."""
    try:
        await db.notifications.insert_one(doc)
    except DuplicateKeyError:
        return
```

**Sample document**

```json
{
  "_id": {"$uuid": "0193a4b2-7c1e-7d40-9a51-2b6f0c3e8d11"},
  "recipient_id": {"$uuid": "0193a4b2-11aa-7c00-8e1f-5d2c9b7a6e01"},
  "template": "assignment.selected",
  "category": "TRANSACTIONAL",
  "data": { "assignment_id": "0193a4b2-6f00-7a10-b0c2-9d8e7f6a5b41", "job_title": "Fix leaking kitchen tap",
            "counterpart_name": "Anita S.", "confirm_by": "2026-12-02T11:05:00Z" },
  "link_path": "/worker/assignments/0193a4b2-6f00-7a10-b0c2-9d8e7f6a5b41",
  "dedupe_key": "assignment-selected:0193a4b2-6f00-7a10-b0c2-9d8e7f6a5b41",
  "is_read": false,
  "read_at": null,
  "source_job_id": {"$uuid": "0193a4b2-7b90-7e22-8c01-3a4b5c6d7e8f"},
  "is_demo": true,
  "created_at": {"$date": "2026-12-02T10:50:12.401Z"},
  "expire_at": {"$date": "2027-05-31T10:50:12.401Z"}
}
```

### 6.2 `notification_preferences`

| | |
|---|---|
| Owner module | `notifications` |
| Replaces | Named in SAD §9.5, never defined |
| `_id` | The user's ID (natural key, one document per user) |
| Written by | `PUT /me/notification-preferences` (upsert with optimistic `version`) |
| Missing document | Means "defaults": all categories on, locale from `users.locale` |

Consent (`OPTIONAL_NOTIFICATIONS` in PostgreSQL `consent_records`) is the legal switch. Preferences are the user's finer choices within it. The `notifications.send` handler checks consent first, then preferences. Transactional notifications (selection, confirmation, cancellation, completion, report outcome) cannot be switched off.

**Fields**

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `_id` | UUID | ✓ | = PostgreSQL `users.id` |
| `categories` | object | ✓ | `new_nearby_jobs`, `review_reminders`, `job_updates`, `product_news`: each bool |
| `quiet_hours` | object / null | ✓ | `{ "start": "22:00", "end": "07:00" }` IST; OPTIONAL notifications created in quiet hours are still stored but not surfaced with a toast |
| `schema_version` | int | ✓ | `1` |
| `version` | int | ✓ | Optimistic concurrency, starts at 1 |
| `created_at`, `updated_at` | date | ✓ | |

```python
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
```

**Write pattern (optimistic upsert)**

```python
async def save_preferences(db, user_id, new_values: dict, expected_version: int | None) -> None:
    """Create on first save (expected_version None) or update only if nobody else changed it."""
    now = utcnow()
    if expected_version is None:
        try:
            await db.notification_preferences.insert_one(
                {"_id": user_id, **new_values, "schema_version": 1, "version": 1,
                 "created_at": now, "updated_at": now})
        except DuplicateKeyError:
            raise VersionConflict()
        return
    result = await db.notification_preferences.update_one(
        {"_id": user_id, "version": expected_version},
        {"$set": {**new_values, "updated_at": now}, "$inc": {"version": 1}})
    if result.matched_count == 0:
        raise VersionConflict()          # -> 409 VERSION_CONFLICT
```

**Sample document**

```json
{
  "_id": {"$uuid": "0193a4b2-11aa-7c00-8e1f-5d2c9b7a6e01"},
  "categories": { "new_nearby_jobs": true, "review_reminders": true, "job_updates": true, "product_news": false },
  "quiet_hours": { "start": "22:00", "end": "07:00" },
  "schema_version": 1,
  "version": 3,
  "created_at": {"$date": "2026-11-20T09:00:00Z"},
  "updated_at": {"$date": "2026-12-01T18:22:10Z"}
}
```

### 6.3 `voice_extractions`

| | |
|---|---|
| Owner module | `voice` |
| Replaces | SAD §14.9 `voice_extractions` table |
| Written by | `POST /worker/voice-extractions` (create), `voice.transcribe` handler (status and results), `POST /worker/voice-extractions/{id}/confirm` and `/abandon`, the abandon sweep |
| Retention | Document deleted 30 days after it is confirmed or abandoned (TTL on `expire_at`). Raw audio is a MinIO object referenced from PostgreSQL `media_objects`; it is deleted right after transcription (SAD §14.12). |
| Never stored | The transcript (SAD §18.10). `additionalProperties: false` makes this a database-level guarantee: a stray `transcript` field is rejected. |

**State machine** (SAD §13.9): `PENDING → TRANSCRIBING → EXTRACTING → SUCCEEDED | FAILED`; any non-final state `→ ABANDONED`. Every transition is a single `find_one_and_update` with the current status in the filter, so a duplicate job delivery cannot move the document twice.

**Fields**

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `_id` | UUID | ✓ | Extraction ID returned to the client |
| `user_id` | UUID | ✓ | → `users.id`; every read filters on it (ownership) |
| `audio_media_id` | UUID / null | ✓ | → `media_objects.id`; set to `null` after the audio is deleted |
| `language_hint` | enum | ✓ | `hi`, `en` |
| `status` | enum | ✓ | `PENDING`, `TRANSCRIBING`, `EXTRACTING`, `SUCCEEDED`, `FAILED`, `ABANDONED` |
| `status_history` | array | ✓ | `[{status, at, code}]`, ≤ 10 items (audit of the pipeline) |
| `consent` | object | ✓ | `{notice_version, processor}`: the consent the user gave for this run (VOICE-007) |
| `proposed_fields` | object / null | ✓ | `ProposedProfileFields` (SAD §18.10); `null` until `SUCCEEDED` |
| `missing_fields` | array of string | ✓ | Fields left `null` for low confidence (VOICE-005) |
| `extraction_schema_version` | int | ✓ | Version of `ProposedProfileFields` (SAD §14.6) |
| `stt_model` | string / null | ✓ | e.g. `faster-whisper-small-int8` (VOICE-010) |
| `extractor` | enum / null | ✓ | `RULES`, `LLM` |
| `extractor_version` | string / null | ✓ | |
| `timings_ms` | object | ✓ | `{transcribe, extract}`, integers or null |
| `failure_code` | enum / null | ✓ | `AUDIO_UNREADABLE`, `STT_FAILED`, `EXTRACTION_INVALID`, `TIMEOUT`, `CONSENT_WITHDRAWN` |
| `confirmed_at` | date / null | ✓ | When the worker saved the reviewed values as a profile draft |
| `created_at`, `updated_at` | date | ✓ | |
| `expire_at` | date | ✓ | `created_at + 31 days` at creation (safety net); reset to `closed_at + 30 days` on confirm/abandon |

**Validator and indexes**

```python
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
```

**State transition (example used by the `voice.transcribe` handler)**

```python
async def move_status(db, extraction_id, expected: str, new: str, code: str | None = None,
                      extra_set: dict | None = None) -> dict | None:
    """Atomically move an extraction from `expected` to `new`.

    Returns the updated document, or None if the document was not in `expected`
    (for example a duplicate job delivery, or the user abandoned it meanwhile).
    The caller treats None as 'nothing to do', which makes the handler idempotent.
    """
    now = utcnow()
    return await db.voice_extractions.find_one_and_update(
        {"_id": extraction_id, "status": expected},
        {"$set": {"status": new, "updated_at": now, **(extra_set or {})},
         "$push": {"status_history": {"status": new, "at": now, "code": code}}},
        return_document=ReturnDocument.AFTER,
    )
```

**Sample document** (the Spec §7.3 example after extraction)

```json
{
  "_id": {"$uuid": "0193a4c0-0a00-7b11-9f00-aa11bb22cc33"},
  "user_id": {"$uuid": "0193a4bf-ffee-7d00-8a00-112233445566"},
  "audio_media_id": null,
  "language_hint": "hi",
  "status": "SUCCEEDED",
  "status_history": [
    {"status": "PENDING",      "at": {"$date": "2026-12-02T09:00:00Z"}, "code": null},
    {"status": "TRANSCRIBING", "at": {"$date": "2026-12-02T09:00:02Z"}, "code": null},
    {"status": "EXTRACTING",   "at": {"$date": "2026-12-02T09:00:21Z"}, "code": null},
    {"status": "SUCCEEDED",    "at": {"$date": "2026-12-02T09:00:21Z"}, "code": null}
  ],
  "consent": { "notice_version": "voice-v1", "processor": "Workly server (local Whisper)" },
  "proposed_fields": {
    "display_name":      { "value": "Ramesh Kumar", "confidence": 0.92, "heard_as": null },
    "primary_trade":     { "value": "mason", "confidence": 0.88, "heard_as": "mistri" },
    "skills":            { "value": null, "confidence": null },
    "experience_years":  { "value": 12, "confidence": 0.90, "heard_as": "barah saal" },
    "locality_text":     { "value": "Rohtak", "confidence": 0.85, "heard_as": null,
                           "locality_id": {"$uuid": "0193a000-0000-7000-8000-0000000000b1"} },
    "service_radius_km": { "value": 25, "confidence": 0.80, "heard_as": "pachees kilometre" },
    "expected_daily_wage_paise": { "value": 90000, "confidence": 0.86, "heard_as": "nine hundred" },
    "availability":      { "value": null, "confidence": null }
  },
  "missing_fields": ["skills", "availability"],
  "extraction_schema_version": 1,
  "stt_model": "faster-whisper-small-int8",
  "extractor": "RULES",
  "extractor_version": "rules-1.0.0",
  "timings_ms": { "transcribe": 18950, "extract": 12 },
  "failure_code": null,
  "confirmed_at": null,
  "created_at": {"$date": "2026-12-02T09:00:00Z"},
  "updated_at": {"$date": "2026-12-02T09:00:21Z"},
  "expire_at": {"$date": "2027-01-02T09:00:00Z"}
}
```

### 6.4 `match_events`

| | |
|---|---|
| Owner module | `matching` |
| Replaces | SAD §14.9 `match_events` table |
| Written by | `matching` after every ranked search, job feed, dispatch candidate pick, preview and application (contexts in the validator) |
| Read by | Pagination (`match_event_id` in the cursor, SAD §15.14), application explainability, offline evaluation of weights, new-worker exposure KPI |
| Retention | 180 days via TTL on `created_at` (SAD §14.12) |
| Privacy | No coordinates and no exact distances: only distance bands (SAD §20.11) |

**Fields**

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `_id` | UUID | ✓ | The `match_event_id` |
| `context` | enum | ✓ | `WORKER_SEARCH`, `JOB_FEED`, `DISPATCH`, `PREVIEW`, `APPLICATION` |
| `requester_id` | UUID / null | ✓ | → `users.id`; null for system dispatch; set to null on account deletion |
| `position_id` | UUID / null | ✓ | → `job_positions.id` when ranking for a position |
| `config_version` | string | ✓ | → `match_configs.version` |
| `filters` | object | ✓ | Trade, radius band, availability, demand type, pay floor; no coordinates |
| `results` | array | ✓ | ≤ 500 items: `{subject_id, rank, score, components{S,D,A,E,R,W}, distance_band}`; `subject_id` is a worker user ID (search/dispatch) or a position ID (job feed) |
| `result_count` | int | ✓ | Total eligible candidates before pagination |
| `page` | int | ✓ | 1 for the first page |
| `latency_ms` | int | ✓ | Retrieval + scoring time |
| `is_demo` | bool | ✓ | Requester is a demo user |
| `created_at` | date | ✓ | TTL anchor |

```python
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
```

**Write pattern.** The search response is computed first; the event is then inserted with a 200 ms timeout. If the insert fails, the search still returns (telemetry is loss-tolerant) and the cursor carries `config_version` itself, so the next page still works without the event. When an application is created, the score at that moment is copied into PostgreSQL `applications.match_score`, so the candidate screen never depends on a telemetry document that may have expired.

**Sample document** (SAD §15.10 worked example; shortened to two results)

```json
{
  "_id": {"$uuid": "0193a4d1-1111-7aaa-8bbb-cccccccccc01"},
  "context": "WORKER_SEARCH",
  "requester_id": {"$uuid": "0193a4b2-2222-7c00-8e1f-5d2c9b7a6e02"},
  "position_id": {"$uuid": "0193a4b2-3333-7c00-8e1f-5d2c9b7a6e03"},
  "config_version": "mc-2026-12-v1",
  "filters": { "trade_code": "plumber", "radius_band": "5-10", "availability": "NOW_OR_SOON",
               "demand_type": "INSTANT", "min_pay_paise": null, "min_experience_years": null, "locality_id": null },
  "results": [
    { "subject_id": {"$uuid": "0193a4a0-0000-7000-8000-0000000000a1"}, "rank": 1, "score": 89.0,
      "components": { "S": 30.0, "D": 21.5, "A": 15.0, "E": 8.0, "R": 9.5, "W": 5.0 }, "distance_band": "1-3" },
    { "subject_id": {"$uuid": "0193a4a0-0000-7000-8000-0000000000a2"}, "rank": 2, "score": 83.7,
      "components": { "S": 30.0, "D": 19.8, "A": 15.0, "E": 5.0, "R": 9.0, "W": 5.0 }, "distance_band": "1-3" }
  ],
  "result_count": 4,
  "page": 1,
  "latency_ms": 38,
  "is_demo": true,
  "created_at": {"$date": "2026-12-02T10:41:00Z"}
}
```

### 6.5 `product_events`

| | |
|---|---|
| Owner module | `analytics` |
| Replaces | SAD §14.9 `product_events` table |
| Written by | `analytics.track` background job (business events) and the web app beacon endpoint (UI events), never inline in a business transaction |
| Retention | 180 days raw (TTL); daily rollups in `daily_metrics` are kept |
| Privacy | `actor_pseudonym = HMAC-SHA256(ANALYTICS_PEPPER, user_id)`; never phone, OTP, token, raw voice, review text, address or coordinates (Spec §16.4) |

| Field | Type | Required | Rules |
|---|---|:-:|---|
| `_id` | UUID | ✓ | |
| `name` | string | ✓ | Approved snake_case event name from Spec §16.4, e.g. `job_published`; checked against an allow-list in code as well |
| `actor_pseudonym` | string / null | ✓ | 64 hex chars |
| `properties` | object | ✓ | ≤ 30 keys, scalar values only (enforced in Pydantic) |
| `source` | enum | ✓ | `API`, `WORKER`, `WEB` |
| `is_demo` | bool | ✓ | |
| `created_at` | date | ✓ | TTL anchor |

```python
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
```

**Sample document**

```json
{
  "_id": {"$uuid": "0193a4e0-4444-7d00-8000-000000000e01"},
  "name": "job_published",
  "actor_pseudonym": "5f0c3d7e9b1a2c4d6e8f0a1b3c5d7e9f1a2b3c4d5e6f708192a3b4c5d6e7f809",
  "properties": { "demand_type": "INSTANT", "positions": 1, "trade_code": "plumber", "locality_city": "Gurugram" },
  "source": "WORKER",
  "is_demo": true,
  "created_at": {"$date": "2026-12-02T10:40:02Z"}
}
```

### 6.6 `daily_metrics`

| | |
|---|---|
| Owner module | `analytics` |
| Replaces | Named in SAD §9.5 / §17.9, never defined |
| `_id` | IST date string `YYYY-MM-DD` |
| Written by | `analytics.rollup_daily` (00:30 IST) with `replace_one(..., upsert=True)`, so a re-run overwrites the same day (idempotent) |
| Read by | `/admin` and `/admin/analytics` dashboards (ADM-009), CSV export (ADM-011) |
| Retention | Kept for the life of the pilot (aggregates only, no personal data) |

The metrics are the Spec §3.4 KPIs, computed with the Spec §16.5 definitions. Business counts are read from PostgreSQL (authoritative); funnel counts come from `product_events`. Demo data is excluded (`is_demo = false`) unless `includes_demo` is true.

```python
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
```

**Sample document**

```json
{
  "_id": "2026-12-01",
  "date": {"$date": "2026-11-30T18:30:00Z"},
  "includes_demo": false,
  "metrics": { "worker_activation_rate": 0.64, "valid_job_publication_rate": 0.81, "search_to_response_rate": 0.22,
               "median_time_to_suitable_candidate_s": 95, "position_fill_rate": 0.58, "instant_median_response_s": 240,
               "completion_rate": 0.9, "review_participation_rate": 0.71, "repeat_hiring_rate": 0.12,
               "new_worker_exposure_share": 0.18, "median_report_resolution_s": 14400, "api_success_rate": 0.996 },
  "counts": { "jobs_published": 26, "jobs_drafted": 32, "assignments_confirmed": 19, "assignments_completed": 17 },
  "schema_version": 1,
  "generated_at": {"$date": "2026-12-01T19:00:04Z"}
}
```

### 6.7 `api_request_stats`

| | |
|---|---|
| Owner module | `analytics` |
| Replaces | SAD §14.9 `api_request_stats` table |
| `_id` | `"<minute ISO>|<route_class>|<status_class>"` e.g. `"2026-12-02T10:41Z|search|2xx"` |
| Written by | API middleware. Each API process keeps counters in memory and flushes them every 10 seconds with one `bulk_write` of upserts. Losing up to 10 seconds of stats on a crash is acceptable. |
| Read by | `/admin/system` (SAD §24.11) |
| Retention | 30 days via TTL on `minute` |

Latency buckets are an **object with named keys**, not an array: `$inc` on `latency.lt100` creates the key on first upsert, whereas `$inc` on an array index of a missing array would create an object anyway.

```python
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
```

**Flush code**

```python
async def flush_request_stats(db, buckets: dict[tuple[datetime, str, str], Counter]) -> None:
    """Write the in-memory per-minute counters with one bulk upsert. Never raises:
    telemetry must not break request handling, so failures are only logged."""
    ops = []
    for (minute, route_class, status_class), c in buckets.items():
        ops.append(UpdateOne(
            {"_id": f"{minute:%Y-%m-%dT%H:%MZ}|{route_class}|{status_class}"},
            {"$inc": {"count": c["count"], **{f"latency.{k}": c[k] for k in LATENCY_KEYS if c[k]}},
             "$setOnInsert": {"minute": minute, "route_class": route_class, "status_class": status_class}},
            upsert=True))
    if ops:
        try:
            await db.api_request_stats.bulk_write(ops, ordered=False)
        except PyMongoError:
            log.warning("request_stats.flush_failed", buckets=len(ops))
```

**Sample document**

```json
{
  "_id": "2026-12-02T10:41Z|search|2xx",
  "minute": {"$date": "2026-12-02T10:41:00Z"},
  "route_class": "search",
  "status_class": "2xx",
  "count": 37,
  "latency": { "lt50": 21, "lt100": 12, "lt250": 4 }
}
```

### 6.8 `_migrations`

Bookkeeping for the MongoDB migration runner (§13.2). Not used by the application.

```python
MIGRATIONS_VALIDATOR = validator(
    required=["_id", "checksum", "applied_at", "duration_ms"],
    properties={"_id": string(4, 120, r"^m[0-9]{4}_[a-z0-9_]+$"),
                "checksum": string(64, 64, r"^[0-9a-f]{64}$"),
                "applied_at": DATE,
                "duration_ms": int_range(0, 86_400_000)},
)
```

### 6.9 Collection registry used by the migration

```python
# apps/api/app/infra/mongo/collections.py
"""Single list of every MongoDB collection with its validator and indexes.
The m0001 migration and the test fixtures both read this list, so tests always
run against exactly the schema production uses."""

COLLECTIONS: dict[str, tuple[dict, list[IndexModel]]] = {
    "notifications":            (NOTIFICATIONS_VALIDATOR,            NOTIFICATIONS_INDEXES),
    "notification_preferences": (NOTIFICATION_PREFERENCES_VALIDATOR, NOTIFICATION_PREFERENCES_INDEXES),
    "voice_extractions":        (VOICE_EXTRACTIONS_VALIDATOR,        VOICE_EXTRACTIONS_INDEXES),
    "match_events":             (MATCH_EVENTS_VALIDATOR,             MATCH_EVENTS_INDEXES),
    "product_events":           (PRODUCT_EVENTS_VALIDATOR,           PRODUCT_EVENTS_INDEXES),
    "daily_metrics":            (DAILY_METRICS_VALIDATOR,            DAILY_METRICS_INDEXES),
    "api_request_stats":        (API_REQUEST_STATS_VALIDATOR,        API_REQUEST_STATS_INDEXES),
}
```

---

## 7. Relationships

### 7.1 PostgreSQL entity-relationship diagram (core business tables)

Infrastructure tables (`background_jobs`, `idempotency_records`, `rate_limit_counters`, `otp_challenges`, `audit_logs`) are left out to keep the diagram readable; their references are in §7.2.

```mermaid
erDiagram
    users ||--o{ user_capabilities : has
    users ||--o{ admin_role_grants : "granted"
    users ||--o{ auth_sessions : "signs in with"
    users ||--o| worker_profiles : "has (WORKER)"
    users ||--o| demand_profiles : "has (DEMAND)"
    users ||--o{ media_objects : owns
    localities ||--o{ worker_profiles : "located in"
    localities ||--o{ jobs : "located in"
    trades ||--o{ skills : contains
    worker_profiles ||--o{ worker_trades : offers
    trades ||--o{ worker_trades : ""
    worker_profiles ||--o{ worker_skills : has
    skills ||--o{ worker_skills : ""
    worker_profiles ||--|| worker_availability : has
    worker_profiles ||--o{ worker_unavailable_ranges : has
    worker_profiles ||--o{ worker_work_history : declares
    worker_profiles ||--o{ portfolio_items : shows
    media_objects ||--o| portfolio_items : ""
    users ||--o{ jobs : owns
    jobs ||--o{ job_revisions : "versioned as"
    jobs ||--|{ job_positions : contains
    jobs ||--o{ job_media : shows
    jobs ||--o{ dispatch_rounds : "dispatches (INSTANT)"
    job_positions ||--o{ applications : receives
    job_positions ||--o{ offers : "invites via"
    dispatch_rounds ||--o{ offers : sends
    job_positions ||--o{ assignments : fills
    job_revisions ||--o{ assignments : "accepted terms"
    applications ||--o| assignments : "becomes"
    offers ||--o| assignments : "becomes"
    assignments ||--o{ assignment_events : "history"
    assignments ||--|{ review_rights : "unlocks (2 on completion)"
    review_rights ||--o| reviews : "used by"
    reviews ||--o{ review_scores : "dimensions"
    reviews ||--o| review_responses : "answered by"
    users ||--o{ reputation_aggregates : "as WORKER / DEMAND"
    users ||--o{ verification_records : "subject of"
    users ||--o{ blocks : blocks
    users ||--o{ reports : files
    reports ||--o{ report_notes : "internal notes"
    users ||--o{ consent_records : gives
    users ||--o{ privacy_requests : makes
```

### 7.2 Cardinality and delete behaviour

| Relationship | Cardinality | Enforced by | On parent delete |
|---|---|---|---|
| user → worker profile | 1 : 0..1 | `worker_profiles.user_id UNIQUE` | Users are never hard-deleted; they are anonymised (§11.3) |
| user → demand profile | 1 : 0..1 | `demand_profiles.user_id UNIQUE` | as above |
| worker profile → trades | 1 : 1..n, exactly one primary | PK + `uq_one_primary_trade`; "at least one" checked at publish | `CASCADE` |
| worker profile → availability | 1 : 1 | PK = FK; row created with the profile | `CASCADE` |
| worker → unavailable ranges | 1 : n, non-overlapping | `EXCLUDE USING gist` | `CASCADE` |
| job → positions | 1 : 1..n (Instant exactly 1) | FK; count checked in `validate_for_publication` | `CASCADE` (only drafts are ever deleted) |
| job → revisions | 1 : n, immutable | `UNIQUE (job_id, revision_no)`; no `UPDATE` grant | `RESTRICT` |
| position → applications | 1 : n, one *active* per worker | `uq_active_application` (partial unique) | `RESTRICT` |
| position → offers | 1 : n, one *open* per worker | `uq_open_offer` | `RESTRICT` |
| position → assignments | 1 : n, ≤ `openings` live, one live per worker | `fill_bounds` + reservation predicate + `uq_live_assignment` | `RESTRICT` |
| assignment → events | 1 : n, append-only | FK; insert-only grant | `RESTRICT` |
| assignment → review rights | 1 : 0 or 2 | `UNIQUE (assignment_id, reviewer_id)`; created in the completion transaction | `RESTRICT` |
| review right → review | 1 : 0..1 | `reviews.review_right_id UNIQUE` | `RESTRICT` |
| review → response | 1 : 0..1 | `review_responses.review_id` PK | `RESTRICT` |
| user → verification record per kind | 1 : 0..1 per kind | `uq_verification_kind` | `RESTRICT` |
| report → target | n : 1, polymorphic | No FK (`target_type` + `target_id`); existence checked at creation | Report kept |

Business rows are never hard-deleted by the application. `RESTRICT` (the PostgreSQL default when no `ON DELETE` is given) protects history; `CASCADE` is used only for rows that are pure parts of a parent that may itself be deleted while still a draft.

### 7.3 Cross-store references (MongoDB ↔ PostgreSQL)

No database enforces these. §9.5 explains how they stay correct.

| From (MongoDB) | Field | To (PostgreSQL) | If the target disappears |
|---|---|---|---|
| `notifications` | `recipient_id` | `users.id` | Deleted by the account-deletion handler |
| `notifications` | `source_job_id` | `background_jobs.id` | Fine: tracing only, jobs are purged after 7–30 days |
| `notification_preferences` | `_id` | `users.id` | Deleted by the account-deletion handler |
| `voice_extractions` | `user_id` | `users.id` | Deleted by the account-deletion handler |
| `voice_extractions` | `audio_media_id` | `media_objects.id` | Set to `null` by `voice.delete_audio` |
| `voice_extractions` | `proposed_fields.locality_text.locality_id` | `localities.id` | Localities are never deleted (only `is_active=false`) |
| `match_events` | `requester_id`, `results[].subject_id` | `users.id` / `job_positions.id` | Set to `null` by the account-deletion handler; otherwise expires by TTL |
| `match_events` | `position_id` | `job_positions.id` | Positions are never deleted after publication |
| `match_events` | `config_version` | `match_configs.version` | Configs are never deleted |

| From (PostgreSQL) | Column | To (MongoDB) | If the target disappears |
|---|---|---|---|
| `applications` | `match_event_id` | `match_events._id` | Expected after 180 days; `applications.match_score` keeps the needed value |
| `worker_profiles` | `voice_extraction_id` | `voice_extractions._id` | Expected after 30 days; it only records provenance (`source = 'VOICE_ASSISTED'` stays) |

### 7.4 Embed or reference: the decisions and why

**Inside PostgreSQL (JSONB vs. separate table)**

| Data | Choice | Why |
|---|---|---|
| Worker preferences (food, transport, shift) | JSONB in `worker_profiles` | Never filtered in SQL; shown as a block; shape may grow |
| Weekly schedule | JSONB in `worker_availability` | Read whole, evaluated in Python for "available soon" |
| Job revision content | JSONB snapshot in `job_revisions` | Immutable copy of the terms; must not change if `job_positions` later changes |
| Position benefits | JSONB in `job_positions` | Same codes as worker preferences; display only |
| Match config | JSONB in `match_configs` | Versioned document loaded at startup |
| Dimension averages | JSONB in `reputation_aggregates` | Rebuildable display values |
| Worker trades, skills, positions, review scores | **Separate tables** | Filtered and joined in hot queries (candidate retrieval, review dimension averages) and need FKs to the catalogue |

**Inside MongoDB (embedded array/object vs. separate collection)**

| Data | Choice | Why |
|---|---|---|
| Voice `status_history`, `proposed_fields`, `timings_ms` | Embedded | Always read with the extraction; bounded (≤ 10 history items) |
| Match `results` | Embedded array (≤ 500) | Written once, read whole for pagination/evaluation; ≈ 80 KB worst case, far below the 16 MB document limit |
| Notification `data` | Embedded object | Template-specific; read with the notification |
| Preference `categories` | Embedded object | One small settings document per user |
| Notifications vs. preferences | **Separate collections** | Different lifecycle (TTL vs. permanent) and different write paths |
| Daily metrics | One document per day | Natural key, idempotent replace |

---

## 8. Consistency, transactions and concurrency

### 8.1 Consistency classes (SAD §14.2) mapped to this design

| Data / action | Requirement | Store | Mechanism in this design |
|---|---|---|---|
| Position opening and assignment | Strong | PostgreSQL | One transaction; reservation `UPDATE ... WHERE filled_count < openings` (row lock) + `fill_bounds` CHECK + `uq_live_assignment` |
| Job revision and publication | Strong | PostgreSQL | One transaction; `version` check on `jobs` |
| Review rights right after completion | Strong | PostgreSQL | Same transaction as `assignments.status = 'COMPLETED'` |
| One review per participant | Strong | PostgreSQL | `reviews.review_right_id UNIQUE`, `UNIQUE (assignment_id, reviewer_id)` |
| Admin role grant and audit | Strong | PostgreSQL | Same transaction writes `admin_role_grants` + `audit_logs` |
| Notification after business change | Eventual | PG → MongoDB | `background_jobs` row in the business transaction → handler inserts into MongoDB with unique `dedupe_key` |
| Reputation aggregate | Eventual, rebuildable | PostgreSQL | `reputation.refresh` job recomputes from `reviews`/`assignments` |
| Analytics dashboard | Eventual | PG + MongoDB → MongoDB | Nightly `analytics.rollup_daily` |
| Voice extraction status | Eventual to polling client | MongoDB | Single-document atomic transitions (§6.3) |
| Match telemetry | Best effort | MongoDB | Insert after response; failure tolerated (§6.4) |

### 8.2 Transaction boundaries (all PostgreSQL)

Every transaction below runs at PostgreSQL's default `READ COMMITTED` isolation. Correctness comes from row locks taken by `UPDATE ... WHERE <predicate>`, unique constraints and version checks, not from a stricter isolation level. No transaction calls MongoDB, MinIO, the OTP sender or Whisper (SAD §14.3).

| # | Use case | Rows written in one transaction |
|---|---|---|
| T1 | Verify OTP / sign in | `otp_challenges` (consume, `WHERE consumed_at IS NULL AND attempts < 5 AND expires_at > now()`), `users` (insert or `phone_verified_at`), `auth_sessions` (insert), `verification_records` (PHONE → VERIFIED, first time) |
| T2 | Refresh session | `auth_sessions` (rotate hashes, `WHERE id = :sid AND revoked_at IS NULL`); reuse → revoke + `audit_logs` |
| T3 | Publish worker profile | `worker_profiles` (state + `version`), `consent_records` (if granted now), `background_jobs` (`worker.profile_published`, `analytics.track`) |
| T4 | Publish job | `jobs` (status, `current_revision_id`, `version`), `job_revisions` (insert), `job_positions` (status OPEN), `background_jobs` (`job.published`, `job.expire` at `expires_at`, `analytics.track`); Instant also `dispatch_rounds` #1 + 5 `offers` + `dispatch.round_timeout` |
| T5 | Material job edit | `job_revisions` (new), `jobs` (`current_revision_id`, `version`), `job_positions`, `background_jobs` (`notifications.send` per affected participant) |
| T6 | Select applicant | Reserve opening on `job_positions`; recompute `jobs.status`; `applications` → SELECTED; `assignments` (PENDING_CONFIRMATION, `confirm_by`); `assignment_events`; `background_jobs` (notifications) |
| T7 | Accept offer / dispatch | Reserve opening; `offers` → ACCEPTED; `assignments` (CONFIRMED); `assignment_events`; other round offers → CANCELLED; `jobs.dispatch_status`; `worker_availability.available_now_until = NULL` (Instant); `background_jobs` |
| T8 | Any assignment transition | `assignments` (`WHERE id = :id AND status = :expected AND version = :v`), `assignment_events`; release opening when cancelled; `background_jobs` |
| T9 | Complete assignment | T8 + two `review_rights` + `background_jobs` (`assignment.completed`) |
| T10 | Submit review | `reviews` + `review_scores`; if the other side has also submitted, both → PUBLISHED and `reputation.refresh` jobs |
| T11 | Moderation decision | Target row (`reviews`/`portfolio_items`/`jobs`/`users`/`worker_work_history`/`job_media`), `reports` (if from a report), `audit_logs`, `background_jobs` |
| T12 | Admin role grant/revoke | `admin_role_grants`, `audit_logs` |
| T13 | Suspend / restore user | `users.status`, `worker_profiles.publication_state` (+ `state_before_suspension`), `auth_sessions` revoke, `audit_logs`, `background_jobs` |
| T14 | Deletion request | `privacy_requests`, `worker_profiles` → PAUSED, open `jobs` → CLOSED, `background_jobs` (`privacy.execute_deletion`, run_at = +14 days) |
| T15 | Consent change | `consent_records` (insert), plus the withdrawal effect from SAD §20.9 (e.g. `worker_profiles` → PAUSED, `location_precision` → LOCALITY) |
| T16 | Idempotent command wrapper | `idempotency_records` insert happens in the **same** transaction as the command (T4–T11), so a retry after commit returns the stored response |

### 8.3 Concurrency controls

| Control | Where it is used |
|---|---|
| **Conditional update (row lock)** | Opening reservation (§10.1), OTP consumption, offer acceptance (`WHERE status = 'SENT' AND expires_at > now()`), every state transition (`WHERE status = :expected`) |
| **Unique and partial-unique indexes** | One profile per user, one active application, one open offer, one live assignment per worker per position, one review per right, one response per review, one active admin role, one active match config, one open deletion request, job dedupe keys; MongoDB: notification dedupe |
| **CHECK / EXCLUDE constraints** | `fill_bounds`, overlapping unavailable ranges, mock-only verification, demand-type fields |
| **Optimistic `version`** | Profiles, jobs, positions, applications, assignments, reviews, reports, verification records, availability; MongoDB `notification_preferences` |
| **Idempotency keys** | Every command marked **I** in SAD Appendix C (`idempotency_records`) |
| **Atomic single-document updates** | All MongoDB writes (status predicate in the filter, `$inc`, `$push`) |
| **Deadlock / serialization retry** | The unit of work retries the whole transaction up to 3 times on SQLSTATE `40P01` (deadlock) and `40001`, then returns `503` |

**Lock ordering rule** (prevents deadlocks): when a transaction touches several of these, it locks them in this order: `jobs` → `job_positions` → `applications`/`offers` → `assignments` → `worker_availability`.

---

## 9. Cross-store write patterns

### 9.1 The one rule

PostgreSQL commits first. MongoDB follows. A MongoDB write that must not be lost is driven by a `background_jobs` row created in the PostgreSQL transaction, and its handler is idempotent. Nothing ever needs to roll back MongoDB because PostgreSQL failed.

### 9.2 Pattern A: outbox to MongoDB (must not be lost)

Used for `notifications`, `product_events` from business events, and `daily_metrics`.

```mermaid
sequenceDiagram
    participant API
    participant PG as PostgreSQL
    participant W as Worker
    participant M as MongoDB
    API->>PG: BEGIN; business rows + background_jobs(notifications.send, dedupe_key); COMMIT
    W->>PG: claim job (SKIP LOCKED)
    W->>M: insert_one(notification) — unique (recipient_id, dedupe_key)
    alt inserted, or DuplicateKeyError (already done)
        W->>PG: job SUCCEEDED
    else MongoDB unavailable
        W->>PG: job RETRY with backoff (max 8 attempts, then DEAD + admin alert)
    end
```

Guarantee: at-least-once delivery from the outbox plus the unique key gives effectively-once storage.

### 9.3 Pattern B: MongoDB document created by an API request (voice extraction)

The extraction document must exist before the job runs, and the client needs its ID immediately.

1. **PostgreSQL read checks:** worker capability, `VOICE_PROCESSING` consent granted for the current notice version, `media_objects` row owned by the user with `kind = 'VOICE_AUDIO'` and `state = 'READY'`, rate limit `voice_extraction`.
2. **MongoDB insert:** `voice_extractions` with `status = 'PENDING'` and a generated `_id`.
3. **PostgreSQL transaction:** insert `background_jobs` (`voice.transcribe`, payload `{extraction_id}`, dedupe key `extraction_id`).
4. Return `202 {extraction_id}`.

If step 3 fails, step 2 left an orphan `PENDING` document. The abandon sweep (`voice.abandon_stale`, every 15 minutes) moves any `PENDING` document older than 30 minutes with no job, and any non-final document older than 24 hours, to `ABANDONED` and enqueues `voice.delete_audio`. Nothing is lost, and the user simply retries.

**Confirming an extraction** (VOICE-003/004): the worker submits the corrected values as an ordinary profile draft update. PostgreSQL transaction T3-style writes `worker_profiles`/`worker_trades` with `source = 'VOICE_ASSISTED'` and `voice_extraction_id`. After commit, the API sets `confirmed_at` and the new `expire_at` on the MongoDB document. If that second write fails, the profile is still correct; the sweep later closes the document as `ABANDONED`, which only shortens its diagnostic life.

### 9.4 Pattern C: loss-tolerant telemetry

Used for `match_events` and `api_request_stats`. The write happens after the response is computed, with a short timeout, and errors are logged, not raised. These collections may miss rows during a MongoDB outage; dashboards show a gap, business behaviour is unaffected.

### 9.5 Keeping cross-store references correct

| Risk | Control |
|---|---|
| MongoDB document points at a user who was deleted | `privacy.execute_deletion` deletes or nulls that user's MongoDB data **before** anonymising PostgreSQL (§11.3); both steps are idempotent and the job retries until both succeed |
| A handler writes for a user who no longer exists | Handlers re-read the PostgreSQL state first (SAD §17.8) and skip if the user is `DELETED` |
| Orphan voice documents | Abandon sweep (§9.3) |
| Drift found later | Weekly `mongo.reconcile` job: samples `recipient_id`/`user_id` values from MongoDB, checks them against `users`, deletes documents of `DELETED` users, and logs counts. It never modifies PostgreSQL. |

### 9.6 New job types this design adds (extends SAD §17.7 / §17.9)

| Job type | Trigger | Store written | Dedupe key |
|---|---|---|---|
| `voice.abandon_stale` | Scheduler, every 15 min | MongoDB `voice_extractions`; PG `background_jobs` (`voice.delete_audio`) | tick time |
| `mongo.reconcile` | Scheduler, weekly (Sunday 04:00 IST) | MongoDB | tick time |
| `notifications.send` (changed) | Unchanged triggers | Now inserts into MongoDB instead of PostgreSQL | unchanged |
| `analytics.track` (changed) | Unchanged triggers | Now inserts into MongoDB | none |
| `analytics.rollup_daily` (changed) | Unchanged | Reads PG + MongoDB, writes MongoDB `daily_metrics` | date |

Removed scheduled purges (MongoDB TTL now does them): `matching.purge_events`, `analytics.purge_request_stats`, `voice.purge_old`, and the delete half of `analytics.rollup_daily`.

---

## 10. Key queries

### 10.1 Opening reservation (HIRE-007), unchanged from SAD §13.8

```sql
UPDATE job_positions
SET    filled_count = filled_count + 1,
       status = CASE WHEN filled_count + 1 = openings THEN 'FILLED' ELSE 'PARTIALLY_FILLED' END,
       version = version + 1,
       updated_at = now()
WHERE  id = :position_id
  AND  status IN ('OPEN', 'PARTIALLY_FILLED')
  AND  filled_count < openings
RETURNING id;
-- 0 rows => 409 POSITION_ALREADY_FILLED. Two concurrent callers: the second waits on the row lock,
-- re-evaluates the WHERE clause after the first commits, and gets 0 rows if it was the last opening.
```

Release is the mirror (`filled_count - 1`, status recomputed, `WHERE filled_count > 0`). The job status is then recomputed from its positions in the same transaction.

### 10.2 Candidate retrieval

SAD §15.9 is used as written, with one change: the "no overlapping live assignment" hard filter (SAD §15.8) now uses `jobs.start_at`/`jobs.end_at` [NEW]:

```sql
  AND NOT EXISTS (
        SELECT 1 FROM assignments a JOIN jobs j2 ON j2.id = a.job_id
        WHERE a.worker_user_id = wp.user_id
          AND a.status IN ('PENDING_CONFIRMATION','CONFIRMED','IN_PROGRESS')
          AND tstzrange(j2.start_at, COALESCE(j2.end_at, j2.start_at + interval '4 hours'))
              && tstzrange(:job_start, :job_end))
```

### 10.3 Current consent (`privacy.has_consent`)

```sql
SELECT action = 'GRANT' AND notice_version = :current_notice_version AS has_consent
FROM   consent_records
WHERE  user_id = :user_id AND purpose = :purpose
ORDER  BY created_at DESC
LIMIT  1;           -- uses ix_consent_latest; no row => no consent
```

### 10.4 Reputation refresh (rebuild from source, SAD §15.8)

```sql
-- :m = 5, :prior = 4.0 (from the active match_config)
INSERT INTO reputation_aggregates AS ra
  (user_id, as_role, published_review_count, average_score, smoothed_score, completed_assignments,
   repeat_hire_count, refreshed_at)
SELECT :user_id, :as_role,
       count(r.id),
       round(avg(r.overall_score)::numeric, 2),
       round(((:m * :prior + coalesce(sum(r.overall_score), 0)) / (:m + count(r.id)))::numeric, 2),
       (SELECT count(*) FROM assignments a
         WHERE a.status = 'COMPLETED'
           AND (CASE :as_role WHEN 'WORKER' THEN a.worker_user_id ELSE a.demand_user_id END) = :user_id),
       (SELECT count(*) FROM assignments a
         WHERE a.status = 'COMPLETED' AND a.is_repeat_hire
           AND (CASE :as_role WHEN 'WORKER' THEN a.worker_user_id ELSE a.demand_user_id END) = :user_id),
       now()
FROM   reviews r
WHERE  r.subject_id = :user_id AND r.status = 'PUBLISHED'
  AND  r.direction = CASE :as_role WHEN 'WORKER' THEN 'DEMAND_REVIEWS_WORKER' ELSE 'WORKER_REVIEWS_DEMAND' END
ON CONFLICT (user_id, as_role) DO UPDATE
SET published_review_count = EXCLUDED.published_review_count,
    average_score          = EXCLUDED.average_score,
    smoothed_score         = EXCLUDED.smoothed_score,
    completed_assignments  = EXCLUDED.completed_assignments,
    repeat_hire_count      = EXCLUDED.repeat_hire_count,
    refreshed_at           = EXCLUDED.refreshed_at;
-- dimension_averages, late_cancellation_count and reliability_flags are refreshed by a second
-- statement in the same handler (review_scores join; assignments.is_late_cancellation; resolved reports).
```

### 10.5 Notification inbox (MongoDB)

```python
async def inbox_page(db, user_id, before: tuple[datetime, UUID] | None, limit: int = 20) -> list[dict]:
    """Newest-first page of the user's notifications. The cursor is (created_at, _id) of the
    last item already shown, which keeps pages stable when new notifications arrive."""
    query: dict = {"recipient_id": user_id}
    if before:
        ts, last_id = before
        query["$or"] = [{"created_at": {"$lt": ts}},
                        {"created_at": ts, "_id": {"$lt": last_id}}]
    cursor = (db.notifications.find(query, projection={"recipient_id": 0, "source_job_id": 0})
              .sort([("created_at", -1), ("_id", -1)]).limit(limit))     # uses ix_inbox
    return await cursor.to_list(length=limit)

async def unread_count(db, user_id) -> int:
    return await db.notifications.count_documents({"recipient_id": user_id, "is_read": False})  # ix_unread

async def mark_read(db, user_id, notification_id) -> None:
    # recipient_id in the filter is the ownership check (no IDOR).
    await db.notifications.update_one({"_id": notification_id, "recipient_id": user_id, "is_read": False},
                                      {"$set": {"is_read": True, "read_at": utcnow()}})
```

### 10.6 Job-queue claim and rate limits

Unchanged from SAD §10.8 (claim with `FOR UPDATE SKIP LOCKED`) and SAD §19.11 (`INSERT ... ON CONFLICT DO UPDATE SET count = count + 1`). Both stay in PostgreSQL (D-10).

---

## 11. Retention and deletion

### 11.1 Retention matrix (both stores)

| Data | Store | Retention | Mechanism |
|---|---|---|---|
| `otp_challenges` | PG | 24 h after expiry/consumption | `identity.purge_otp` (hourly) |
| Raw voice audio (MinIO + `media_objects`) | PG + MinIO | Deleted right after transcription; ≤ 24 h on failure | `voice.delete_audio` + `media.purge_expired` |
| `voice_extractions` | **MongoDB** | 30 days after confirmation/abandonment (31 days max from creation) | **TTL** on `expire_at` |
| `auth_sessions` | PG | 30 days after revocation/expiry | `identity.purge_sessions` (daily) |
| `idempotency_records` | PG | 24 h | `core.purge_idempotency` (hourly) |
| `rate_limit_counters` | PG | 2 h | `core.purge_ratelimits` (hourly) |
| `api_request_stats` | **MongoDB** | 30 days | **TTL** on `minute` |
| `match_events` | **MongoDB** | 180 days | **TTL** on `created_at` |
| `product_events` | **MongoDB** | 180 days raw | **TTL** on `created_at` (rollup runs nightly, long before expiry) |
| `daily_metrics` | **MongoDB** | Kept | none (aggregates only) |
| `notifications` | **MongoDB** | 180 days (D-12) | **TTL** on `expire_at` |
| `notification_preferences` | **MongoDB** | Until account deletion | deletion handler |
| `audit_logs` | PG | 1 year | `audit.purge_expired` (monthly, owner role) |
| `background_jobs` | PG | 7 days succeeded / 30 days dead | `jobs.purge_finished` (daily) |
| Privacy export file | PG + MinIO | 7 days | `media_objects.delete_after` + `media.purge_expired` |
| Deleted-account PII | PG + MongoDB | After 14-day grace | `privacy.execute_deletion` (§11.3) |
| Business records (jobs, assignments, reviews, reports) | PG | Kept for integrity; personal fields anonymised on account deletion | §11.3 |

### 11.2 Withdrawal effects that touch data (SAD §20.9)

| Consent withdrawn | Data change |
|---|---|
| `PROFILE_PUBLICATION` | `worker_profiles.publication_state = 'PAUSED'` |
| `LOCATION_MATCHING` | `base_location` and job `location` replaced by the locality centroid; `location_precision = 'LOCALITY'` |
| `CONTACT_REVEAL` | No data change; `/contact` refuses |
| `VOICE_PROCESSING` | Open extractions → `ABANDONED` (`failure_code = 'CONSENT_WITHDRAWN'`), audio deletion enqueued |
| `OPTIONAL_NOTIFICATIONS` | Handler stops creating `OPTIONAL` notifications |
| `MOCK_VERIFICATION_DEMO` | Mock `verification_records` for the user deleted |

### 11.3 Account deletion across both stores (extends SAD §13.12)

`privacy.execute_deletion` runs after the 14-day grace. Each step is idempotent, so the job can retry from the top.

1. Re-check in PostgreSQL that the request is still `VERIFIED`/`IN_PROGRESS` and no assignment is active; set `IN_PROGRESS`.
2. **MongoDB:** `notifications.delete_many({recipient_id})`, `notification_preferences.delete_one({_id})`, `voice_extractions.delete_many({user_id})`, `match_events.update_many({requester_id}, {$set: {requester_id: null}})`, and null the user in `results[].subject_id` with an `arrayFilters` update. (`match_events` has no index on `results.subject_id`; the update scans a TTL-bounded collection, which is acceptable for a rare, background operation at MVP volume.) `product_events` are already pseudonymous and are left to expire.
3. **MinIO:** delete the user's media objects; mark `media_objects.state = 'DELETED'`.
4. **PostgreSQL transaction:** `users.phone_e164 = NULL`, `phone_hash` = HMAC of a random value, `display_name = NULL`, `status = 'DELETED'`; `worker_profiles`/`demand_profiles` display names replaced with "Deleted user", bio/photo cleared, locations replaced with the locality centroid; `auth_sessions` revoked; `consent_records` kept (legal record); assignments, reviews and reports kept with the anonymised user; `audit_logs` row without personal content; request `COMPLETED`.

`users.phone_hash` is overwritten with an HMAC of a random value in step 4. Leaving the real hash would make the `UNIQUE` constraint block the person from registering again with the same number, and would keep a link between the anonymised row and the phone number.

---

## 12. Access control (database users and roles)

### 12.1 PostgreSQL roles (updates SAD §14.11)

| Role | Used by | Grants |
|---|---|---|
| `workly_owner` | Alembic only | Owns the schema; DDL; the only role that may `DELETE` from `audit_logs` (retention job) |
| `workly_app` | API and worker | `SELECT, INSERT, UPDATE, DELETE` on business tables; **only `SELECT, INSERT`** on `audit_logs`, `assignment_events`, `consent_records`, `job_revisions` |
| `workly_readonly` | Optional BI tool | `SELECT` on aggregate views only (`daily_metrics` moved to MongoDB, see 12.2) |
| `workly_backup` | `pg_dump` | Read access sufficient for `pg_dump` |

### 12.2 MongoDB users and roles [NEW]

`mongod` runs with authentication on (`--auth`), also in Docker Compose. Credentials come from environment variables like the PostgreSQL ones.

```javascript
// infra/mongo/init-users.js — run once by the mongo container's init hook
db = db.getSiblingDB("workly");

db.createRole({
  role: "worklyApp",
  privileges: [
    { resource: { db: "workly", collection: "notifications" },            actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "notification_preferences" }, actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "voice_extractions" },        actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "match_events" },             actions: ["find", "insert", "update"] },   // update = anonymise only
    { resource: { db: "workly", collection: "product_events" },           actions: ["find", "insert"] },             // append-only
    { resource: { db: "workly", collection: "daily_metrics" },            actions: ["find", "insert", "update"] },
    { resource: { db: "workly", collection: "api_request_stats" },        actions: ["find", "insert", "update"] }
  ],
  roles: []
});

db.createUser({ user: process.env.MONGO_APP_USER, pwd: process.env.MONGO_APP_PASSWORD,
                roles: [{ role: "worklyApp", db: "workly" }] });
db.createUser({ user: process.env.MONGO_MIGRATE_USER, pwd: process.env.MONGO_MIGRATE_PASSWORD,
                roles: [{ role: "dbOwner", db: "workly" }] });            // collMod, createIndexes, _migrations
db.createUser({ user: process.env.MONGO_READONLY_USER, pwd: process.env.MONGO_READONLY_PASSWORD,
                roles: [{ role: "read", db: "workly" }] });               // analyst; narrow further if needed
// Backups use the built-in "backup" role on the admin database.
```

TTL deletions are performed by the server itself, so the app role does not need `remove` on the TTL-only collections.

---

## 13. Migrations and seed data

### 13.1 PostgreSQL: Alembic (unchanged approach, SAD §14.8)

- `apps/api/migrations/versions/0001_initial.py` creates everything in §5 in the order written.
- One migration per schema change, reviewed like code. Expand → migrate → contract for anything old code still reads.
- Large backfills run as resumable background jobs in batches of 1,000 rows, not inside a migration.
- CI runs `alembic upgrade head` on an empty database and on a copy of the previous release's schema.

### 13.2 MongoDB: in-repo migration runner [NEW]

MongoDB has no Alembic, and the schema here is small, so a 40-line runner is enough. It is run by the same one-shot `migrate` container right after Alembic.

```python
# apps/api/app/infra/mongo/migrate.py
"""Apply MongoDB migrations in order, exactly once each.

Each migration is a module in app/infra/mongo/migrations/ with:
    ID = "m0001_initial"
    async def up(db) -> None: ...
Applied migrations are recorded in the `_migrations` collection with a checksum
of their source, so editing an already-applied migration fails loudly instead of
silently diverging between environments. Run: python -m app.infra.mongo.migrate
"""
import asyncio, hashlib, inspect, time
from datetime import datetime, timezone

from app.infra.mongo.client import create_client
from app.infra.mongo.migrations import ALL_MIGRATIONS      # ordered list of modules
from app.infra.mongo.collections import MIGRATIONS_VALIDATOR
from app.settings import settings


async def run() -> None:
    client = create_client(settings.mongo_migrate_uri)
    db = client[settings.mongo_db]
    if "_migrations" not in await db.list_collection_names():
        await db.create_collection("_migrations", validator=MIGRATIONS_VALIDATOR)
    for migration in ALL_MIGRATIONS:
        checksum = hashlib.sha256(inspect.getsource(migration).encode()).hexdigest()
        applied = await db["_migrations"].find_one({"_id": migration.ID})
        if applied:
            if applied["checksum"] != checksum:
                raise RuntimeError(f"{migration.ID} was edited after it was applied; add a new migration instead")
            continue
        started = time.monotonic()
        await migration.up(db)                               # each up() must be safe to re-run
        await db["_migrations"].insert_one({
            "_id": migration.ID, "checksum": checksum,
            "applied_at": datetime.now(timezone.utc),
            "duration_ms": int((time.monotonic() - started) * 1000)})
        print(f"applied {migration.ID}")
    await client.close()


if __name__ == "__main__":
    asyncio.run(run())
```

```python
# apps/api/app/infra/mongo/migrations/m0001_initial.py
"""Create every collection with its validator and indexes (§6).

Safe to re-run: existing collections get their validator re-applied with collMod,
and create_indexes is a no-op for indexes that already exist with the same options."""
from app.infra.mongo.collections import COLLECTIONS

ID = "m0001_initial"


async def up(db) -> None:
    existing = set(await db.list_collection_names())
    for name, (schema, indexes) in COLLECTIONS.items():
        if name in existing:
            await db.command("collMod", name, validator=schema,
                             validationLevel="strict", validationAction="error")
        else:
            await db.create_collection(name, validator=schema,
                                       validationLevel="strict", validationAction="error")
        if indexes:
            await db[name].create_indexes(indexes)
```

**How to change a MongoDB collection later**

| Change | Steps |
|---|---|
| Add an optional field | New migration: `collMod` with the new validator (field in `properties`, not in `required`). Deploy code that writes it. |
| Add a required field | Expand: validator allows it as optional → deploy writers → backfill in batches → contract: second migration adds it to `required`. |
| Rename / remove a field | Expand (allow both) → deploy code reading both and writing the new one → backfill → contract (remove the old one from the validator). Never in one release. |
| Change a payload shape (e.g. `ProposedProfileFields` v2) | Bump `extraction_schema_version`; readers handle both versions until all v1 documents have expired by TTL. |
| Change a TTL | `collMod` with `index: {name: "ttl_created_at", expireAfterSeconds: N}`. |
| Add an index | `create_indexes` in a new migration (MongoDB builds indexes online). |

### 13.3 Seeds (SAD §14.13)

- `seeds/catalog.py` (all environments): unchanged; PostgreSQL only.
- `seeds/demo.py` (non-production only): PostgreSQL as in SAD §14.13, plus MongoDB: a few demo notifications per demo user and one `SUCCEEDED` voice extraction for Ramesh Kumar so the voice review screen can be shown without recording. All rows/documents carry `is_demo = true` where the field exists.
- **Demo reset** (`demo.reset`, SAD §22.11) also clears MongoDB: `delete_many({"is_demo": True})` on `notifications`, `match_events`, `product_events`; `delete_many` on `voice_extractions` and `notification_preferences` for demo user IDs; drops `daily_metrics` documents with `includes_demo: true`.

---

## 14. Data-access layer in FastAPI

### 14.1 Package layout

```text
apps/api/app/
├── infra/
│   ├── db/                     # PostgreSQL
│   │   ├── engine.py           # async engine + sessionmaker (SAD §10.7 pool sizes)
│   │   └── uow.py              # UnitOfWork: one transaction, deadlock retry, outbox writes
│   └── mongo/                  # MongoDB
│       ├── client.py           # AsyncMongoClient factory + FastAPI dependency
│       ├── schema_helpers.py   # §6.0
│       ├── collections.py      # §6.9 registry (validators + indexes)
│       ├── migrate.py          # §13.2 runner
│       └── migrations/         # m0001_initial.py, ...
└── modules/<module>/
    ├── models.py               # SQLAlchemy models (PostgreSQL tables of this module)
    ├── documents.py            # Pydantic models for this module's MongoDB documents
    ├── repository.py           # PostgreSQL queries
    └── mongo_repository.py     # MongoDB queries (only modules that own a collection)
```

**Ownership rule (architecture test):** a MongoDB collection is accessed only by the module that owns it (§3.2), exactly like PostgreSQL tables (SAD §9.2). A test fails the build if, for example, `db.notifications` appears outside `modules/notifications/`.

### 14.2 MongoDB client

```python
# apps/api/app/infra/mongo/client.py
"""One AsyncMongoClient per process, created at startup and closed at shutdown.

The client keeps its own connection pool, so it must be shared, never created per request.
"""
from fastapi import Request
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase


def create_client(uri: str) -> AsyncMongoClient:
    return AsyncMongoClient(
        uri,
        uuidRepresentation="standard",   # Python uuid.UUID <-> BSON Binary subtype 4 (D-06)
        tz_aware=True,                   # dates come back as timezone-aware UTC datetimes
        serverSelectionTimeoutMS=2000,   # fail fast; callers decide whether that is fatal (§15.3)
        maxPoolSize=20,
        appname="workly-api",
    )


def get_mongo(request: Request) -> AsyncDatabase:
    """FastAPI dependency: the shared `workly` database handle."""
    return request.app.state.mongo_db
```

```python
# apps/api/app/main.py (excerpt)
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.mongo_client = create_client(settings.mongo_uri)
    app.state.mongo_db = app.state.mongo_client[settings.mongo_db]
    yield
    await app.state.mongo_client.close()
```

### 14.3 Document models

```python
# apps/api/app/modules/notifications/documents.py
"""Pydantic model for a `notifications` document (§6.1).

The model, not the caller, decides which fields are stored. Validation here catches
mistakes before MongoDB's validator does, with a clearer error message."""
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

NOTIFICATION_RETENTION = timedelta(days=180)        # D-12


class NotificationDoc(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    id: UUID = Field(alias="_id")
    recipient_id: UUID
    template: str = Field(pattern=r"^[a-z_]+\.[a-z_]+$", max_length=80)
    category: Literal["TRANSACTIONAL", "OPTIONAL"]
    data: dict[str, str | int | float | bool | None] = Field(max_length=20)   # safe values only
    link_path: str = Field(pattern=r"^/", max_length=200)
    dedupe_key: str = Field(min_length=1, max_length=200)
    is_read: bool = False
    read_at: datetime | None = None
    source_job_id: UUID
    is_demo: bool
    created_at: datetime
    expire_at: datetime

    @classmethod
    def new(cls, **kwargs) -> "NotificationDoc":
        """Build a fresh notification with timestamps and expiry filled in."""
        now = datetime.now(timezone.utc)
        return cls(created_at=now, expire_at=now + NOTIFICATION_RETENTION, **kwargs)

    def to_mongo(self) -> dict:
        return self.model_dump(by_alias=True)     # emits "_id"
```

### 14.4 Tests

- PostgreSQL: `testcontainers` PostGIS (SAD §25.9), unchanged.
- MongoDB: `testcontainers.mongodb.MongoDbContainer("mongo:8.0")`, session-scoped; the fixture runs `m0001_initial.up(db)` so tests use the real validators and indexes; each test drops documents, not collections.
- **Validator tests:** for every collection, one valid sample document (the samples in §6) must insert, and one test per rule must fail with `WriteError` code 121 (`DocumentValidationFailure`), for example a `transcript` field on `voice_extractions`. Rules a schema cannot express (no phone numbers or addresses inside `notifications.data`) are covered by Pydantic and handler unit tests instead.
- **Idempotency tests:** run `notifications.send` twice with the same payload → one document. Run `voice.transcribe` twice → second run is a no-op.
- **Cross-store test:** stop the MongoDB container mid-test, run a hiring command → it succeeds; notification job goes to `RETRY`; restart MongoDB → job succeeds.

---

## 15. Operations: deployment, backup, health, failure modes

### 15.1 Docker Compose additions (extends SAD §23.8)

```yaml
  mongo:
    image: mongo:8.0
    command: ["--wiredTigerCacheSizeGB", "0.5"]   # small cache: shares the host with PostgreSQL and Whisper
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER}        # setting these turns authentication on
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD}
      MONGO_INITDB_DATABASE: workly
      MONGO_APP_USER: ${MONGO_APP_USER}
      MONGO_APP_PASSWORD: ${MONGO_APP_PASSWORD}
      MONGO_MIGRATE_USER: ${MONGO_MIGRATE_USER}
      MONGO_MIGRATE_PASSWORD: ${MONGO_MIGRATE_PASSWORD}
      MONGO_READONLY_USER: ${MONGO_READONLY_USER}
      MONGO_READONLY_PASSWORD: ${MONGO_READONLY_PASSWORD}
    volumes:
      - mongodata:/data/db
      - ./infra/mongo/init-users.js:/docker-entrypoint-initdb.d/10-init-users.js:ro
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      retries: 6
    restart: unless-stopped
    # No "ports:" entry: reachable only on the internal Compose network (SAD §23.7).

  migrate:
    # ... as SAD §23.8, plus:
    command: ["sh", "-c", "alembic upgrade head && python -m app.infra.mongo.migrate"]
    depends_on:
      db:    { condition: service_healthy }
      mongo: { condition: service_healthy }

volumes:
  mongodata:
```

`api` and `worker` also get `depends_on: mongo` (`service_healthy`).

### 15.2 Environment variables (extends SAD §23.10)

| Variable | Example | Used by |
|---|---|---|
| `MONGO_URI` | `mongodb://workly_app:***@mongo:27017/workly?authSource=workly` | api, worker |
| `MONGO_MIGRATE_URI` | `mongodb://workly_migrate:***@mongo:27017/workly?authSource=workly` | migrate |
| `MONGO_DB` | `workly` | all |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | secret | mongo container first start only |
| `MONGO_APP_USER` / `_PASSWORD`, `MONGO_MIGRATE_USER` / `_PASSWORD`, `MONGO_READONLY_USER` / `_PASSWORD` | secret | init script |
| `ANALYTICS_PEPPER` | secret | `actor_pseudonym` HMAC (already implied by SAD §14.9) |

### 15.3 Health and failure modes

`GET /health/ready` (SAD §22.9) checks PostgreSQL (required) and MongoDB (reported, not required). If MongoDB is down the endpoint returns `200` with `"mongo": "degraded"`, because the core marketplace still works.

| MongoDB unavailable: what happens | User-visible effect |
|---|---|
| Hiring, jobs, profiles, reviews, auth | **Unaffected** (PostgreSQL only) |
| Notifications | Jobs retry with backoff; inbox shows "Notifications are delayed"; they appear when MongoDB returns (up to 8 attempts, about 40 minutes; then `DEAD` and replayable from `/admin/system`) |
| Voice onboarding | `POST /worker/voice-extractions` returns `503 VOICE_UNAVAILABLE`; manual onboarding (VOICE-006) offered |
| Search telemetry, API stats | Silently skipped; dashboards show a gap |
| Daily rollup | Job retries; dashboard shows the previous day |

| PostgreSQL unavailable | Whole API returns `503` (unchanged from SAD §22.3). MongoDB alone is never used to answer business questions. |
|---|---|

### 15.4 Backup and restore (extends SAD §22.5, §22.10)

```bash
# infra/scripts/backup.sh — same cron as pg_dump (daily 02:00 IST; keep 7 daily + 4 weekly)
pg_dump  --format=custom --file="/backups/pg-$(date +%F).dump"  "$DATABASE_URL"
mongodump --uri="$MONGO_BACKUP_URI" --db=workly --gzip --archive="/backups/mongo-$(date +%F).archive.gz"
```

**Restore order:** PostgreSQL first (it is the truth), then MongoDB. The two dumps are taken minutes apart, so they are not a single consistent snapshot. That is acceptable because every MongoDB collection is either derived from PostgreSQL (notifications, metrics), diagnostic (voice, match events) or telemetry. After a restore, run `mongo.reconcile` and delete notifications created after the PostgreSQL dump time (`created_at > :pg_dump_time`), because they may refer to rows the PostgreSQL restore no longer has.

Validation after restore (SAD §22.7): PostgreSQL checks as before, plus `db._migrations.find()` matches the release, and `db.notifications.countDocuments()` is non-zero on a non-empty system.

### 15.5 Sizing at pilot scale (SAD §21.9)

| Collection | Estimated volume (pilot, 180 days) | Size |
|---|---|---|
| `match_events` | ~500 searches/day × 180 days = 90,000 docs × ~20 KB average | ~1.8 GB before compression, ~0.5 GB on disk (WiredTiger snappy) |
| `notifications` | ~2,000/day × 180 days = 360,000 docs × 0.5 KB | ~180 MB |
| `product_events` | ~5,000/day × 180 days = 900,000 docs × 0.3 KB | ~270 MB |
| `api_request_stats` | ~14 route classes × 4 status classes × 1,440 minutes × 30 days (upper bound) | < 1 GB, usually far less |
| `voice_extractions` | < 100/day, 30-day life | < 10 MB |

The largest collection is `match_events`. If disk becomes tight, store only the top 50 results per event (configurable `match_events.max_results`) without changing the schema.

---

## 16. Sample data

A consistent walk-through of the SAD §13.7 Instant flow: Anita (demand) posts an Instant plumber job in Sector 14, Gurugram; Rakesh (worker) accepts from dispatch round 1. UUIDs are shortened to readable but valid values.

### 16.1 PostgreSQL rows

```sql
-- Users and capabilities
INSERT INTO users (id, phone_e164, phone_hash, display_name, locale, status, phone_verified_at, is_demo) VALUES
 ('00000000-0000-7000-8000-00000000a001', '+919999900001', '\x01', 'Anita Sharma', 'hi', 'ACTIVE', now(), true),
 ('00000000-0000-7000-8000-00000000b001', '+919999900011', '\x02', 'Rakesh Kumar', 'hi', 'ACTIVE', now(), true);
INSERT INTO user_capabilities (user_id, capability) VALUES
 ('00000000-0000-7000-8000-00000000a001', 'DEMAND'),
 ('00000000-0000-7000-8000-00000000b001', 'WORKER');

-- Catalogue
INSERT INTO trades (code, label_en, label_hi, synonyms) VALUES ('plumber', 'Plumber', 'प्लंबर', '{nalsaaz,plumber}');
INSERT INTO skills (code, trade_code, label_en, label_hi) VALUES
 ('pipe_repair', 'plumber', 'Pipe repair', 'पाइप मरम्मत'),
 ('leak_fixing', 'plumber', 'Leak fixing', 'लीकेज ठीक करना');
INSERT INTO localities (id, name_en, name_hi, city, state, centroid) VALUES
 ('00000000-0000-7000-8000-00000000c014', 'Sector 14, Gurugram', 'सेक्टर 14, गुरुग्राम', 'Gurugram', 'Haryana',
  ST_SetSRID(ST_MakePoint(77.0430, 28.4720), 4326)::geography);

-- Rakesh's profile (Table 5.1: both skills, primary, 8 years, expects Rs 750/day)
INSERT INTO worker_profiles (id, user_id, display_name, locality_id, base_location, display_location,
                             location_precision, service_radius_km, publication_state, published_at) VALUES
 ('00000000-0000-7000-8000-00000000d001', '00000000-0000-7000-8000-00000000b001', 'Rakesh Kumar',
  '00000000-0000-7000-8000-00000000c014',
  ST_SetSRID(ST_MakePoint(77.0380, 28.4810), 4326)::geography,      -- exact, protected
  ST_SetSRID(ST_MakePoint(77.0400, 28.4800), 4326)::geography,      -- snapped to 0.005 deg
  'DEVICE', 10, 'PUBLISHED', now());
INSERT INTO worker_trades (worker_id, trade_code, is_primary, experience_years, expected_daily_paise, wage_negotiable)
 VALUES ('00000000-0000-7000-8000-00000000d001', 'plumber', true, 8, 75000, true);
INSERT INTO worker_skills VALUES ('00000000-0000-7000-8000-00000000d001', 'pipe_repair'),
                                 ('00000000-0000-7000-8000-00000000d001', 'leak_fixing');
INSERT INTO worker_availability (worker_id, available_now_until)
 VALUES ('00000000-0000-7000-8000-00000000d001', now() + interval '4 hours');

-- Anita's Instant job: created as a DRAFT, then published in transaction T4
INSERT INTO jobs (id, owner_id, demand_type, status, title, locality_id, location, display_location, address_line,
                  search_radius_km, start_at, arrive_within_min, is_demo)
 VALUES ('00000000-0000-7000-8000-00000000e001', '00000000-0000-7000-8000-00000000a001', 'INSTANT', 'DRAFT',
         'Fix leaking kitchen tap', '00000000-0000-7000-8000-00000000c014',
         ST_SetSRID(ST_MakePoint(77.0431, 28.4712), 4326)::geography,
         ST_SetSRID(ST_MakePoint(77.0450, 28.4700), 4326)::geography,
         'H. No. 123, Sector 14', 10, now(), 60, true);
INSERT INTO job_revisions (id, job_id, revision_no, content, is_material_change, created_by)
 VALUES ('00000000-0000-7000-8000-00000000e101', '00000000-0000-7000-8000-00000000e001', 1,
         '{"title":"Fix leaking kitchen tap","demand_type":"INSTANT","positions":[{"trade_code":"plumber","openings":1,"pay_paise":80000,"pay_unit":"DAY"}]}',
         false, '00000000-0000-7000-8000-00000000a001');
UPDATE jobs SET status = 'OPEN', current_revision_id = '00000000-0000-7000-8000-00000000e101',
                dispatch_status = 'ACTIVE', published_at = now(), expires_at = now() + interval '2 hours',
                version = version + 1
 WHERE id = '00000000-0000-7000-8000-00000000e001' AND status = 'DRAFT';
INSERT INTO job_positions (id, job_id, trade_code, required_skills, openings, pay_paise, pay_unit)
 VALUES ('00000000-0000-7000-8000-00000000f001', '00000000-0000-7000-8000-00000000e001', 'plumber',
         '{pipe_repair,leak_fixing}', 1, 80000, 'DAY');

-- Dispatch round 1 and Rakesh's offer
INSERT INTO dispatch_rounds (id, job_id, round_no, radius_km, status, expires_at)
 VALUES ('00000000-0000-7000-8000-0000000d0001', '00000000-0000-7000-8000-00000000e001', 1, 10, 'ACTIVE',
         now() + interval '10 minutes');
INSERT INTO offers (id, position_id, job_id, worker_user_id, dispatch_round_id, status, expires_at)
 VALUES ('00000000-0000-7000-8000-0000000f0001', '00000000-0000-7000-8000-00000000f001',
         '00000000-0000-7000-8000-00000000e001', '00000000-0000-7000-8000-00000000b001',
         '00000000-0000-7000-8000-0000000d0001', 'SENT', now() + interval '10 minutes');

-- Rakesh accepts (transaction T7): reserve, accept, create CONFIRMED assignment, log event
UPDATE job_positions SET filled_count = filled_count + 1, status = 'FILLED', version = version + 1
 WHERE id = '00000000-0000-7000-8000-00000000f001' AND status IN ('OPEN','PARTIALLY_FILLED') AND filled_count < openings;
UPDATE offers SET status = 'ACCEPTED', responded_at = now()
 WHERE id = '00000000-0000-7000-8000-0000000f0001' AND status = 'SENT' AND expires_at > now();
INSERT INTO assignments (id, position_id, job_id, terms_revision_id, worker_user_id, demand_user_id,
                         origin, offer_id, status)
 VALUES ('00000000-0000-7000-8000-0000000a5501', '00000000-0000-7000-8000-00000000f001',
         '00000000-0000-7000-8000-00000000e001', '00000000-0000-7000-8000-00000000e101',
         '00000000-0000-7000-8000-00000000b001', '00000000-0000-7000-8000-00000000a001',
         'DISPATCH', '00000000-0000-7000-8000-0000000f0001', 'CONFIRMED');
INSERT INTO assignment_events (id, assignment_id, actor_id, actor_kind, from_status, to_status, reason_code)
 VALUES ('00000000-0000-7000-8000-0000000e5501', '00000000-0000-7000-8000-0000000a5501',
         '00000000-0000-7000-8000-00000000b001', 'WORKER', NULL, 'CONFIRMED', 'DISPATCH_ACCEPTED');
UPDATE jobs SET status = 'FILLED', dispatch_status = 'FILLED', version = version + 1
 WHERE id = '00000000-0000-7000-8000-00000000e001';
UPDATE dispatch_rounds SET status = 'FILLED' WHERE id = '00000000-0000-7000-8000-0000000d0001';
UPDATE worker_availability SET available_now_until = NULL, version = version + 1
 WHERE worker_id = '00000000-0000-7000-8000-00000000d001';
INSERT INTO background_jobs (id, job_type, payload, dedupe_key) VALUES
 ('00000000-0000-7000-8000-0000000b0001', 'notifications.send',
  '{"recipient_id":"00000000-0000-7000-8000-00000000a001","template":"assignment.dispatch_accepted","dedupe_key":"dispatch-accepted:00000000-0000-7000-8000-0000000a5501"}',
  'dispatch-accepted:00000000-0000-7000-8000-0000000a5501');
```

### 16.2 The resulting MongoDB document

When the worker runs that `notifications.send` job, it writes this to MongoDB:

```json
{
  "_id": {"$uuid": "00000000-0000-7000-8000-00000000aa01"},
  "recipient_id": {"$uuid": "00000000-0000-7000-8000-00000000a001"},
  "template": "assignment.dispatch_accepted",
  "category": "TRANSACTIONAL",
  "data": { "assignment_id": "00000000-0000-7000-8000-0000000a5501", "worker_name": "Rakesh Kumar",
            "job_title": "Fix leaking kitchen tap" },
  "link_path": "/demand/assignments/00000000-0000-7000-8000-0000000a5501",
  "dedupe_key": "dispatch-accepted:00000000-0000-7000-8000-0000000a5501",
  "is_read": false,
  "read_at": null,
  "source_job_id": {"$uuid": "00000000-0000-7000-8000-0000000b0001"},
  "is_demo": true,
  "created_at": {"$date": "2026-12-02T10:46:03Z"},
  "expire_at": {"$date": "2027-05-31T10:46:03Z"}
}
```

The UI shows "Rakesh accepted. Call / WhatsApp now available" (SAD §13.7); the contact itself comes from `GET /assignments/{id}/contact`, never from the notification.

---

## 17. Changes this design requires in the SAD

The SAD v0.2 assumes PostgreSQL only. These sections need an update to match this document (suggested as SAD v0.3). Nothing below changes a product decision.

| SAD section | Change |
|---|---|
| §3.3 Technology baseline | Add **MongoDB 8.0** (`mongo:8.0` image) and **PyMongo async API** (`AsyncMongoClient`); add `testcontainers` MongoDB module |
| §9.5 Module catalogue | `notifications` owns `notifications` + `notification_preferences` (MongoDB); `voice` owns `voice_extractions` (MongoDB); `matching` owns `match_events` (MongoDB); `analytics` owns `product_events`, `daily_metrics`, `api_request_stats` (MongoDB); `workers` adds `worker_work_history`; `jobs` adds `job_media` |
| §10.6, §23.8 Compose | Add `mongo` service and `mongodata` volume; `migrate` also runs the MongoDB runner (§15.1) |
| §14.1 Storage roles | Add a MongoDB row: "Side-effect documents, provider-shaped voice output, match telemetry, analytics events and rollups, API stats. Not used for any business fact." |
| §14.2 Consistency classes | Notification row now crosses stores (§8.1) |
| §14.9 Reference schema | Replace with §5 of this document; remove the 5 tables moved to MongoDB (§5.13) |
| §14.11 Roles | Replace with §12 |
| §14.12 Retention jobs | Replace with §11.1 (four purges become MongoDB TTL indexes) |
| §17.7, §17.9 Jobs | Add `voice.abandon_stale`, `mongo.reconcile`; mark the changed handlers and removed purges (§9.6) |
| §20.12 Data export | Export reads notifications from MongoDB |
| §22.5, §22.10 Backup | Add `mongodump` and the restore order (§15.4) |
| §22.9 Health | `/health/ready` reports MongoDB as degradable (§15.3) |
| §23.10 Env vars | Add the variables in §15.2 |
| §25.9 Tests | Add the MongoDB fixture and validator tests (§14.4) |
| §26.2 Trade-offs | Add "PostgreSQL + MongoDB versus PostgreSQL only" (the cost is one more service to run, back up and secure; the benefit is TTL-managed telemetry and flexible provider-shaped documents kept out of the transactional database) |
| §28 ADRs | Amend ADR-002 ("PostgreSQL is authoritative for business data"); add **ADR-026: Use MongoDB for side-effect documents and telemetry, never inside business transactions** (D-01 to D-05) |
| Appendix A | A-13 gains PyMongo async; new defaults D-12 (180-day notifications) |

---

## 18. Coverage checklists

Every item the architecture document and product spec ask the data layer to support, ticked off against this design. ✅ = covered by a table, column, constraint, index or collection named in the "Where" column. ✅ *(code)* = the data model supports it and the remaining rule is enforced in application code, as the SAD intends.

### 18.1 Every entity named in the SAD and the Spec

| # | Entity (source) | Where in this design | Store | ✓ |
|---|---|---|---|:-:|
| 1 | `users` (SAD §14.9, Spec §13.2) | §5.2 | PG | ✅ |
| 2 | `user_capabilities` / Spec `roles`, `user_roles` (marketplace) | §5.2 | PG | ✅ |
| 3 | `admin_role_grants` / Spec `user_roles` (admin) | §5.2 | PG | ✅ |
| 4 | `otp_challenges` | §5.2 | PG | ✅ |
| 5 | `auth_sessions` / Spec `sessions` | §5.2 | PG | ✅ |
| 6 | `trades` | §5.3 | PG | ✅ |
| 7 | `skills` | §5.3 | PG | ✅ |
| 8 | `localities` | §5.3 | PG | ✅ |
| 9 | `media_objects` | §5.4 | PG | ✅ |
| 10 | `worker_profiles` | §5.5 | PG | ✅ |
| 11 | `worker_trades` | §5.5 | PG | ✅ |
| 12 | `worker_skills` | §5.5 | PG | ✅ |
| 13 | `worker_availability` | §5.5 | PG | ✅ |
| 14 | `worker_unavailable_ranges` | §5.5 | PG | ✅ |
| 15 | Self-declared work history (PROF-007) | §5.5 `worker_work_history` [NEW] | PG | ✅ |
| 16 | `portfolio_items` | §5.8 | PG | ✅ |
| 17 | `demand_profiles` (SAD §14.9 one-liner, Spec §13.2) | §5.6 | PG | ✅ |
| 18 | `jobs` | §5.7 | PG | ✅ |
| 19 | `job_revisions` | §5.7 | PG | ✅ |
| 20 | `job_positions` | §5.7 | PG | ✅ |
| 21 | Job photos (JOB-012) | §5.7 `job_media` [NEW] | PG | ✅ |
| 22 | `applications` | §5.8 | PG | ✅ |
| 23 | `dispatch_rounds` | §5.8 | PG | ✅ |
| 24 | `offers` | §5.8 | PG | ✅ |
| 25 | `assignments` | §5.8 | PG | ✅ |
| 26 | `assignment_events` | §5.8 | PG | ✅ |
| 27 | `verification_records` | §5.10 | PG | ✅ |
| 28 | `review_rights` | §5.10 | PG | ✅ |
| 29 | `reviews` | §5.10 | PG | ✅ |
| 30 | `review_scores` | §5.10 | PG | ✅ |
| 31 | `review_responses` | §5.10 | PG | ✅ |
| 32 | `reputation_aggregates` | §5.10 | PG | ✅ |
| 33 | `blocks` | §5.10 | PG | ✅ |
| 34 | `reports` | §5.10 | PG | ✅ |
| 35 | `report_notes` (SAD §14.9 comment only) | §5.10 | PG | ✅ |
| 36 | `consent_records` | §5.11 | PG | ✅ |
| 37 | `privacy_requests` | §5.11 | PG | ✅ |
| 38 | `audit_logs` | §5.11 | PG | ✅ |
| 39 | `match_configs` | §5.9 | PG | ✅ |
| 40 | `background_jobs` / Spec `outbox_events` | §5.12 | PG | ✅ |
| 41 | `idempotency_records` | §5.12 | PG | ✅ |
| 42 | `rate_limit_counters` | §5.12 | PG | ✅ |
| 43 | `notifications` | §6.1 | MongoDB | ✅ |
| 44 | `notification_preferences` (named only) | §6.2 | MongoDB | ✅ |
| 45 | `voice_extractions` | §6.3 | MongoDB | ✅ |
| 46 | `match_events` | §6.4 | MongoDB | ✅ |
| 47 | `product_events` | §6.5 | MongoDB | ✅ |
| 48 | `daily_metrics` (named only) | §6.6 | MongoDB | ✅ |
| 49 | `api_request_stats` | §6.7 | MongoDB | ✅ |
| 50 | Migration bookkeeping | Alembic `alembic_version`; MongoDB `_migrations` §6.8 | both | ✅ |

### 18.2 Every functional requirement (Spec §7)

**Authentication and account (AUTH)**

| ID | Where the data supports it | ✓ |
|---|---|:-:|
| AUTH-001 | `users`, `otp_challenges`, `verification_records` (PHONE); transaction T1 | ✅ |
| AUTH-002 | `otp_challenges.expires_at`, `attempts CHECK ≤ 5`; `rate_limit_counters` by phone hash and IP hash | ✅ |
| AUTH-003 | `auth_sessions` rotation (T2) | ✅ |
| AUTH-004 | `auth_sessions.revoked_at`, `revoked_reason` (`SIGN_OUT`, `ADMIN`) | ✅ |
| AUTH-005 | `user_capabilities` (one row per capability, add later) | ✅ |
| AUTH-006 | `users.display_name`, `locale`, `version` | ✅ |
| AUTH-007 | `privacy_requests` (DELETION, `scheduled_for`), §11.3 | ✅ |
| AUTH-008 | `users.status = 'DEACTIVATED'`, `worker_profiles` PAUSED; assignments kept | ✅ |
| AUTH-009 | `users.is_demo` + reserved demo number range; enforced by `MockOtpSender` | ✅ *(code)* |

**Worker onboarding and profile (PROF)**

| ID | Where | ✓ |
|---|---|:-:|
| PROF-001 | `worker_trades` (primary, experience, wages), `worker_profiles` (locality, radius), `worker_availability` | ✅ |
| PROF-002 | Secondary `worker_trades` rows with their own `experience_years` and wages | ✅ |
| PROF-003 | Computed from the required columns of §5.5 (no stored score) | ✅ *(code)* |
| PROF-004 | NOT NULL columns, `users.phone_verified_at`, `consent_records` (PROFILE_PUBLICATION), `published_has_date` | ✅ |
| PROF-005 | `PublicWorkerProfile` projection over the same rows | ✅ *(code)* |
| PROF-006 | `publication_state` PAUSED, `version` | ✅ |
| PROF-007 | `worker_work_history` [NEW]; `portfolio_items` SELF_DECLARED | ✅ |
| PROF-008 | `portfolio_items` (caption, `trade_code`, `sort_order` 0–11) + `media_objects` | ✅ |
| PROF-009 | `media_objects` size/type checks, `state`, `scan_state`, re-encode job | ✅ |
| PROF-010 | `portfolio_items.source` + `platform_needs_assignment`; work history is always self-declared | ✅ |
| PROF-011 | `worker_availability` (now + weekly) + `worker_unavailable_ranges` | ✅ |
| PROF-012 | `available_now_until`, `ix_avail_now`, `worker.expire_available_now` | ✅ |
| PROF-013 | `worker_profiles.preferences` (§5.5.1) | ✅ |
| PROF-014 | `display_location`, `locality_id`; `base_location` never projected; distance bands in MongoDB | ✅ |

**Voice onboarding (VOICE)**

| ID | Where | ✓ |
|---|---|:-:|
| VOICE-001 | `media_objects` (VOICE_AUDIO, ≤ 90 s, ≤ 2 MB) + `voice_extractions` | ✅ |
| VOICE-002 | `voice_extractions.status` + `status_history` | ✅ |
| VOICE-003 | Proposals live only in MongoDB until confirmed; `confirmed_at` | ✅ |
| VOICE-004 | No code path writes MongoDB proposals into PostgreSQL; confirmation is an ordinary draft update (§9.3) | ✅ |
| VOICE-005 | `value: null`, `confidence`, `missing_fields` | ✅ |
| VOICE-006 | `worker_profiles.source = 'MANUAL'`; voice is optional | ✅ |
| VOICE-007 | `consent_records` (VOICE_PROCESSING) + `voice_extractions.consent.processor` | ✅ |
| VOICE-008 | `media_objects.delete_after`, `voice.delete_audio`, `audio_media_id → null` | ✅ |
| VOICE-009 | Voice never overwrites profile rows; failures change only the MongoDB document | ✅ |
| VOICE-010 | `stt_model`, `extractor`, `extractor_version`, `confidence`; transcript rejected by validator | ✅ |

**Jobs (JOB)**

| ID | Where | ✓ |
|---|---|:-:|
| JOB-001 | `jobs.status = 'DRAFT'`, `demand_type` | ✅ |
| JOB-002 | `jobs` CHECKs, `published_fields`, `job_revisions.content`, `validate_for_publication` | ✅ |
| JOB-003 | `instant_fields`, `arrive_within_min IN (30,60,120)`; one position rule in code | ✅ |
| JOB-004 | `duration_days`, `start_at`, `end_at`, several `job_positions`, `pay_unit` DAY/JOB, `benefits` | ✅ |
| JOB-005 | `employment_type`, `pay_unit = 'MONTH'` | ✅ |
| JOB-006 | `job_positions` (trade, openings, pay, requirements per position) | ✅ |
| JOB-007 | Status transitions incl. CLOSED; `reposted_from_id`; preview projection | ✅ |
| JOB-008 | `job_revisions.is_material_change`, `change_summary`; notifications in T5 | ✅ |
| JOB-009 | `assignments.terms_revision_id` → immutable `job_revisions` | ✅ |
| JOB-010 | `expires_at`, EXPIRED, `ix_jobs_expiry`, `job.expire` | ✅ |
| JOB-011 | Partial indexes and retrieval filters on `OPEN`/`PARTIALLY_FILLED` only | ✅ |
| JOB-012 | `job_media` [NEW] with `moderation_state` | ✅ |
| JOB-013 | `reports` (FAKE_JOB, target JOB), `jobs` SUSPENDED + `status_before_suspension` | ✅ |
| JOB-014 | `rate_limit_counters` (`job_create`); `ix_jobs_owner` for duplicate warnings | ✅ |

**Discovery (SRCH)**

| ID | Where | ✓ |
|---|---|:-:|
| SRCH-001 | `worker_profiles` + `worker_trades` + `localities`; `ix_worker_base_loc` | ✅ |
| SRCH-002 | `ix_jobs_open_loc`, `ix_positions_trade_open` | ✅ |
| SRCH-003 | Hard filters in the SAD §15.9 query before scoring | ✅ |
| SRCH-004 | `worker_trades` (experience, wages), `worker_availability`, `reputation_aggregates`, `verification_records` | ✅ |
| SRCH-005 | `jobs.demand_type`, `start_at`, `duration_days`, `job_positions.pay_paise` | ✅ |
| SRCH-006 | `localities` (trigram indexes in English and Hindi, centroid) | ✅ |
| SRCH-007 | Components stored in `match_events.results[].components` | ✅ |
| SRCH-008 | `available_now_until > now()` in the query; expiry job | ✅ |
| SRCH-009 | `COALESCE(smoothed_score, 4.0)`; prior in `match_configs` | ✅ |
| SRCH-010 | `publication_state`, `users.status`, `blocks` (both directions, `ix_blocks_blocked`) | ✅ |
| SRCH-011 | Query parameters only; nothing stored | ✅ *(code)* |
| SRCH-012 | Cursor `(score, distance_km, worker_id)` + `config_version` | ✅ |

**Hiring (HIRE)**

| ID | Where | ✓ |
|---|---|:-:|
| HIRE-001 | `applications`, `uq_active_application` | ✅ |
| HIRE-002 | `applications.status = 'WITHDRAWN'` | ✅ |
| HIRE-003 | SHORTLISTED / REJECTED (`rejection_code`) / SELECTED | ✅ |
| HIRE-004 | `offers.sent_by`, `uq_open_offer` | ✅ |
| HIRE-005 | `offers` ACCEPTED / DECLINED, `expires_at`, `ix_offers_expiry` | ✅ |
| HIRE-006 | `assignments` only from T6/T7; `origin_ref` CHECK | ✅ |
| HIRE-007 | Reservation `UPDATE` + `fill_bounds` + `uq_live_assignment` | ✅ |
| HIRE-008 | `assignments.status`, `terms_revision_id` | ✅ |
| HIRE-009 | `cancel_reason` (coded), `cancel_note`, `cancelled_by` | ✅ |
| HIRE-010 | `NO_SHOW_REVIEW`, `reports` (NO_SHOW, `respond_by`); `reliability_flags` only after admin outcome | ✅ |
| HIRE-011 | `COMPLETION_PENDING`, `completion_initiated_by/_at`, `DISPUTED` + report | ✅ |
| HIRE-012 | T9 creates `review_rights`; `reputation_aggregates.completed_assignments`; `portfolio_items` PLATFORM_ASSIGNMENT | ✅ |
| HIRE-013 | `jobs.address_line` and `/contact` only for CONFIRMED participants; `consent_records` (CONTACT_REVEAL); support reveals audited | ✅ |
| HIRE-014 | `assignment_events` (actor, actor kind, from, to, reason, time), insert-only | ✅ |
| HIRE-015 | `offers.repeat_of_assignment_id`, `assignments.is_repeat_hire` | ✅ |

**Reviews (REV)**

| ID | Where | ✓ |
|---|---|:-:|
| REV-001 | `review_rights UNIQUE (assignment_id, reviewer_id)`, `reviews.review_right_id UNIQUE` | ✅ |
| REV-002 | `overall_score` + `review_scores` (`quality`, `punctuality`, `behaviour`) per SAD A-03 | ✅ |
| REV-003 | `review_scores` (`paid_on_time`, `fair_treatment`, `workplace_safety`) per SAD A-03 | ✅ |
| REV-004 | `CHECK (score BETWEEN 1 AND 5)`, `comment ≤ 500`, moderation `status` | ✅ |
| REV-005 | Rights per assignment; one assignment per worker | ✅ |
| REV-006 | `review_rights.window_closes_at` | ✅ |
| REV-007 | `reviews.status` SUBMITTED → PUBLISHED; `reviews.publish_due` | ✅ |
| REV-008 | No update path for content; only moderation states change | ✅ |
| REV-009 | `reports` target REVIEW / REVIEW_RESPONSE, categories incl. DISCRIMINATION, PRIVACY | ✅ |
| REV-010 | `review_responses` (PK = `review_id`), own `status` | ✅ |
| REV-011 | `reputation_aggregates.published_review_count` | ✅ |
| REV-012 | `reputation_aggregates.smoothed_score` | ✅ |
| REV-013 | `late_cancellation_count`, `reliability_flags` separate from scores | ✅ |

**Trust (TRUST)**

| ID | Where | ✓ |
|---|---|:-:|
| TRUST-001 | `verification_records.kind = 'PHONE'` row separate from others | ✅ |
| TRUST-002 | `is_mock` + `mvp_mock_only` CHECK | ✅ |
| TRUST-003 | `is_mock` returned in every badge projection; UI copy | ✅ *(code)* |
| TRUST-004 | `evidence_type`, `status` | ✅ |
| TRUST-005 | `no_background` CHECK | ✅ |
| TRUST-006 | `reviewer_id`, `decision_reason`, `audit_logs` (T11) | ✅ |
| TRUST-007 | `expires_at`, EXPIRED, REVOKED | ✅ |
| TRUST-008 | `users.phone_verified_at`, `reputation_aggregates (DEMAND)`, resolved `reports` | ✅ |
| TRUST-009 | `reports.category` list | ✅ |
| TRUST-010 | Retrieval hard filters do not read `verification_records` | ✅ |

**Administration (ADM)**

| ID | Where | ✓ |
|---|---|:-:|
| ADM-001 | Indexes for lookup on users, jobs, applications, assignments, reviews, reports | ✅ |
| ADM-002 | `users.status`, `status_reason`, `audit_logs` (T13) | ✅ |
| ADM-003 | `jobs` SUSPENDED / CLOSED, `status_before_suspension` | ✅ |
| ADM-004 | `moderation_state` on `reviews`, `review_responses`, `portfolio_items`, `worker_work_history`, `job_media` | ✅ |
| ADM-005 | `verification_records` + `ix_verification_queue` | ✅ |
| ADM-006 | `reports` (status, `assigned_to`, outcome, `resolved_at`) + `report_notes` | ✅ |
| ADM-007 | NOT NULL `reason` columns, `resolved_fields` CHECK, `audit_logs.reason` | ✅ |
| ADM-008 | Projections (SAD §20.10); phone only via audited `users.phone_lookup` | ✅ *(code)* |
| ADM-009 | `daily_metrics`, `api_request_stats` | ✅ |
| ADM-010 | `audit_logs` insert-only grant | ✅ |
| ADM-011 | `daily_metrics` export; `export` rate limit | ✅ |
| ADM-012 | `admin_role_grants` + `audit_logs` (T12); SUPER_ADMIN check | ✅ |

**Total: 109 of 109 requirements covered** (103 fully by the data model, 6 by the data model plus application code as intended).

### 18.3 Data architecture rules in SAD §14

| SAD rule | Where | ✓ |
|---|---|:-:|
| §14.1 Storage roles | §3, §17 (MongoDB row added) | ✅ |
| §14.2 Each consistency class | §8.1 | ✅ |
| §14.3 Five transaction examples (publish, select, complete, moderate, admin grant) | §8.2 T4, T6/T7, T9, T11, T12 | ✅ |
| §14.3 No external calls inside transactions | §8.2, D-03 | ✅ |
| §14.4 Row locking, unique constraints, optimistic versions, idempotency keys, status predicates, short transactions | §8.3 | ✅ |
| §14.5 Idempotency record fields (actor, operation, key, fingerprint, response/resource, expiry, conflict) | `idempotency_records` (+ `resource_id`) | ✅ |
| §14.6 Versioning: API contracts | Out of data scope (OpenAPI) | ✅ n/a |
| §14.6 Versioning: job revisions | `job_revisions.revision_no`, `content_schema_version` | ✅ |
| §14.6 Versioning: accepted terms | `assignments.terms_revision_id` | ✅ |
| §14.6 Versioning: consent notices | `consent_records.notice_version` | ✅ |
| §14.6 Versioning: matching weights | `match_configs.version`, `match_events.config_version` | ✅ |
| §14.6 Versioning: review moderation state | `reviews.status`, `version`, `audit_logs` | ✅ |
| §14.6 Versioning: provider extraction schema | `voice_extractions.extraction_schema_version`, `extractor_version` | ✅ |
| §14.7 Retention as monitored jobs / TTL | §11.1 | ✅ |
| §14.7 Media deletion removes object and reference | `voice.delete_audio`, `media.purge_expired`, `deleted_at` | ✅ |
| §14.7 Deletion stops discovery first | T14 before §11.3 | ✅ |
| §14.7 Raw voice shorter than profile fields | §11.1 | ✅ |
| §14.8 Versioned migrations, expand/contract, batch backfills, tests | §13 | ✅ |
| §14.9 Conventions (UUIDv7, timestamps, version, TEXT+CHECK enums, paise, geography, `is_demo`) | §4 | ✅ |
| §14.9 Table-ordering note | §5 creation order | ✅ |
| §14.10 Review dimensions by direction | `review_scores.dimension` CHECK + domain check | ✅ |
| §14.11 Database roles | §12.1 (PG), §12.2 (MongoDB) | ✅ |
| §14.12 Every retention row | §11.1 | ✅ |
| §14.13 Seeds and demo data | §13.3 | ✅ |

### 18.4 State machines (SAD §13.9) against the stored enums

| State machine | Column / field | All states present | ✓ |
|---|---|---|:-:|
| Job | `jobs.status` | DRAFT, OPEN, PARTIALLY_FILLED, FILLED, IN_PROGRESS, COMPLETED, CLOSED, CANCELLED, EXPIRED, SUSPENDED (+ `status_before_suspension`) | ✅ |
| Position | `job_positions.status` | OPEN, PARTIALLY_FILLED, FILLED, CLOSED | ✅ |
| Application | `applications.status` | SUBMITTED, SHORTLISTED, SELECTED, REJECTED, WITHDRAWN, EXPIRED | ✅ |
| Offer | `offers.status` | SENT, ACCEPTED, DECLINED, CANCELLED, EXPIRED | ✅ |
| Assignment | `assignments.status` | PENDING_CONFIRMATION, CONFIRMED, IN_PROGRESS, COMPLETION_PENDING, COMPLETED, CANCELLED, DISPUTED, NO_SHOW_REVIEW | ✅ |
| Review | `reviews.status` | SUBMITTED, PUBLISHED, HIDDEN, REMOVED | ✅ |
| Report | `reports.status` + `outcome` | OPEN, ASSIGNED, AWAITING_INFO, RESOLVED, DISMISSED; 7 outcome codes | ✅ |
| Verification | `verification_records.status` | NOT_STARTED, PENDING, VERIFIED, REJECTED, EXPIRED, REVOKED | ✅ |
| Voice extraction | `voice_extractions.status` (MongoDB) | PENDING, TRANSCRIBING, EXTRACTING, SUCCEEDED, FAILED, ABANDONED | ✅ |
| Privacy request | `privacy_requests.status` | SUBMITTED, VERIFIED, IN_PROGRESS, COMPLETED, REJECTED (+ CANCELLED during grace) | ✅ |
| Background job | `background_jobs.status` | PENDING, RUNNING, RETRY, SUCCEEDED, DEAD | ✅ |
| Dispatch | `dispatch_rounds.status`, `jobs.dispatch_status` | ACTIVE, FILLED, TIMED_OUT, CANCELLED; job-level FALLBACK | ✅ |
| Worker profile | `worker_profiles.publication_state` | DRAFT, PUBLISHED, PAUSED, SUSPENDED | ✅ |
| Media | `media_objects.state` | PENDING_UPLOAD, PROCESSING, READY, REJECTED, DELETED | ✅ |

### 18.5 Workflow rules that need stored data

| Rule (SAD) | Where | ✓ |
|---|---|:-:|
| §13.7 Dispatch: 5 per round, 10-minute window, one widening, fallback, 2-hour TTL | `dispatch_rounds` (`round_no IN (1,2)`, `radius_km`, `expires_at`), `offers`, `jobs.dispatch_status`, `jobs.expires_at`; values in `match_configs.config` | ✅ |
| §13.7 Available-now switched off on Instant confirmation | T7 updates `worker_availability` | ✅ |
| §13.8 Reserve at selection/acceptance; confirmation windows 15 min / 48 h / 72 h | `assignments.confirm_by`, `ix_assign_confirm_by` | ✅ |
| §13.9 Completion auto-confirm after 72 h | `completion_initiated_at`, `ix_assign_completion` | ✅ |
| §13.10 Multi-position project | `job_positions` per trade, independent reservation | ✅ |
| §13.11 Cancellation codes, late cancellation, no-show handling | `cancel_reason` CHECK, `is_late_cancellation`, `reports.respond_by`, `reliability_flags` | ✅ |
| §13.12 Deletion with 14-day grace | `privacy_requests.scheduled_for`, §11.3 | ✅ |
| §13.13 Refresh rotation + reuse detection | `auth_sessions.current_hash`, `previous_hash`, `rotated_at` | ✅ |
| §13.14 Employment reviews only when engagement ends | Same assignment states; no special data | ✅ |
| §15.8 Score inputs S, D, A, E, R, W | `worker_skills`/`required_skills`, PostGIS distance, availability rows, `experience_years`, `smoothed_score`, wage columns incl. `expected_hourly_paise` | ✅ |
| §15.13 Match configuration document | `match_configs.config`, one active | ✅ |
| §17.7 Every job type | `background_jobs.job_type`; new/changed types §9.6 | ✅ |
| §19.9 Audit events (sign-in, role, suspension, moderation, verification, reports, contact access, privacy, config, demo reset) | `audit_logs.action` | ✅ |
| §19.11 Rate limiters | `rate_limit_counters` | ✅ |
| §19.12 Admin permissions | `admin_role_grants.role` (permissions static in code) | ✅ |
| §19.14 Upload limits | `media_objects` size, duration and kind checks; counts in code | ✅ |
| §20.9 All 7 consent purposes | `consent_records.purpose` CHECK | ✅ |
| §20.11 Display grid, distance bands, no tracking | `display_location`; `match_events` bands; no location history table | ✅ |
| §20.12 Data export | `privacy_requests` ACCESS_EXPORT + `export_media_id`; MongoDB notifications read | ✅ |

### 18.6 SAD Appendix A items that touch data

| ID | How this design reflects it | ✓ |
|---|---|:-:|
| A-01 | Dispatch tables + fallback (`jobs.dispatch_status = 'FALLBACK'`) | ✅ |
| A-02 | Prior 4.0 / m = 5 in `match_configs.config`; used in §10.4 | ✅ |
| A-03 | `review_scores.dimension` CHECK lists the report's six dimensions | ✅ |
| A-04 | `voice_extractions.stt_model`, `extractor` (RULES/LLM) | ✅ |
| A-07 | `media_objects.object_key` (MinIO) | ✅ |
| A-10 | Reservation at selection/acceptance (§10.1) | ✅ |
| A-11 | `_paise` integer columns everywhere | ✅ |
| A-12 | UUIDv7 in both stores (D-06) | ✅ |
| A-13 | SQLAlchemy + asyncpg + GeoAlchemy2 + Alembic kept; PyMongo async added (D-08) | ✅ |
| A-14 | Job queue stays in PostgreSQL (`background_jobs`) | ✅ |
| A-15 | `media_objects.scan_state = 'NOT_SCANNED'` | ✅ |
| A-16 | `api_request_stats` (now MongoDB) | ✅ |
| A-17 | Rate limits stay in PostgreSQL (D-10) | ✅ |
| A-20 | `display_location` grid, distance bands | ✅ |
| A-21 | Dispatch timings in `match_configs.config.instant_dispatch` | ✅ |
| A-22 | `assignments.confirm_by` windows | ✅ |
| A-23 | `review_rights.window_closes_at`, completion auto-confirm | ✅ |
| A-24 | Seeds: Gurugram/Rohtak localities, six trades | ✅ |
| A-27 | `admin_role_grants.granted_by` nullable for the CLI bootstrap | ✅ |
| A-29 | No check-in review table in the MVP | ✅ |
| A-30 | `label_hi`, `name_hi`, `users.locale` | ✅ |

---

## 19. Open points

| ID | Question | Default in this document |
|---|---|---|
| O-1 | Is 180 days the right retention for notifications? | 180 days (D-12) |
| O-2 | Should `match_events` store all ranked results (up to 500) or only the top 50? | All, with a config switch to cap it (§15.5) |
| O-3 | Will the app later need real-time push (e.g. live notification badges via MongoDB change streams)? | Not in the MVP. If needed, convert the standalone `mongod` to a single-node replica set; no schema change |
| O-4 | `expected_hourly_paise` [NEW] was added so `pay_unit = 'HOUR'` positions can be scored for wage fit. Keep it, or drop `HOUR` from `pay_unit`? | Keep |
| O-5 | Should more data (for example portfolio captions or job revision snapshots) move to MongoDB? | No. Both are tied to business rows by foreign keys and moderation; moving them would break transactional consistency for no gain |

*End of document.*
