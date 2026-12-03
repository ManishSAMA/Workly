# Workly Folder Structure

| | |
|---|---|
| **Document** | Workly Folder Structure and Code Organisation |
| **Version** | 1.0 |
| **Date** | 2 December 2026 |
| **Status** | Draft for team review |
| **Builds on** | System Architecture Document (SAD) v0.2 §11.10, §11.11, §12.7, §25.9 · Database Design (DB) v1.0 §14.1 · API Design (API) v1.0 §29.1 |
| **Stack** | FastAPI modular monolith (Python 3.12) · PostgreSQL 16 + PostGIS · MongoDB 8 · Next.js App Router + Tailwind + Motion · Docker Compose |

---

## Table of Contents

1. [Purpose and how to read this document](#1-purpose-and-how-to-read-this-document)
2. [Decisions and reconciliations](#2-decisions-and-reconciliations)
3. [The whole repository at a glance](#3-the-whole-repository-at-a-glance)
4. [Root files](#4-root-files)
5. [Backend: `apps/api/`](#5-backend-appsapi)
6. [Backend modules: the 17 packages and what lives in each](#6-backend-modules-the-17-packages-and-what-lives-in-each)
7. [Migrations and seed data](#7-migrations-and-seed-data)
8. [Backend tests](#8-backend-tests)
9. [Frontend: `apps/web/`](#9-frontend-appsweb)
10. [Frontend tests](#10-frontend-tests)
11. [Infrastructure: `infra/` and `docker-compose.yml`](#11-infrastructure-infra-and-docker-composeyml)
12. [Documentation: `docs/`](#12-documentation-docs)
13. [CI, scripts and load tests](#13-ci-scripts-and-load-tests)
14. [Naming conventions](#14-naming-conventions)
15. [File header and comment templates](#15-file-header-and-comment-templates)
16. ["Where does this go?" quick lookup](#16-where-does-this-go-quick-lookup)
17. [Order to create the folders](#17-order-to-create-the-folders)
18. [Changes this document requires in the SAD, DB and API documents](#18-changes-this-document-requires-in-the-sad-db-and-api-documents)

---

## 1. Purpose and how to read this document

This document fixes **where every piece of Workly's code, configuration, test and document lives**, and what each folder and key file is for. A new team member should be able to open any folder, read its line in this document, and know what belongs there and what does not.

It does not introduce new architecture. It merges the layouts already sketched in three places (SAD §11.10–§11.11 and §12.7, DB §14.1, API §29.1), resolves the places where they disagree (§2), and fills in the folders those sketches left out (frontend routes in full, infrastructure, docs, scripts, tests).

**Guiding rule: keep it simple.** The structure has exactly three layers of nesting that matter:

1. **Repository** → `apps/` (code you run), `infra/` (how it is deployed), `docs/` (how it is explained).
2. **App** → `apps/api/` (FastAPI) and `apps/web/` (Next.js).
3. **Module or feature** → one folder per business area, each with the same small set of files.

If you know one backend module, you know all 17. If you know one frontend feature, you know all of them.

**Reading order**

- Everyone: §2, §3, §14.
- Backend developers: §5, §6, §7, §8, §15.
- Frontend developers: §9, §10, §15.
- Whoever sets up the repository: §4, §11, §13, §17.

**Labels**

| Label | Meaning |
|---|---|
| **[SAD x.y]**, **[DB x.y]**, **[API x.y]** | The item comes from that section of the named document |
| **[NEW]** | Added by this document; listed in §18 so the other documents can be updated |
| **[FS-Dnn]** | A decision made in §2 |
| *(optional)* | Create the file only when the module needs it |

---

## 2. Decisions and reconciliations

The three source documents were written in sequence and use slightly different names for the same folders. These decisions pick one name for each so the codebase has a single answer.

| ID | Decision | Sources that disagreed | Why |
|---|---|---|---|
| FS-D01 | Backend infrastructure adapters live in **`apps/api/app/infra/`**, not `app/infrastructure/`. | SAD §11.11 uses `infrastructure/`; DB §13.2, §14.1 and its code use `infra/`. | DB v1.0 is newer and its code samples (`app.infra.mongo.migrate`) are already written against `infra/`. Shorter import paths. |
| FS-D02 | The PostgreSQL engine and unit of work live in **`app/infra/db/`** (`engine.py`, `uow.py`, `base.py`). `app/core/db.py` is not created. | SAD §11.11 puts them in `core/db.py`; DB §14.1 puts them in `infra/db/`. | Both databases' connection code then sits side by side (`infra/db/`, `infra/mongo/`). `core/` stays for request-level cross-cutting code only. |
| FS-D03 | Runtime settings live in **`app/core/config.py`** and are imported as `from app.core.config import settings`. | SAD §11.11 names `core/config.py`; DB §13.2 code imports `app.settings`. | One location. The DB code sample is updated in §18. |
| FS-D04 | Each backend module uses **flat files** (`router.py`, `service.py`, `domain.py`, …), not sub-packages (`api/`, `application/`, `domain/`). | SAD §11.1 shows sub-packages; SAD §11.11, DB §14.1 and API §29.1 all show flat files. | Flat files are simpler and are what the more detailed sections use. A module may split a file into a same-named package (for example `service.py` → `service/`) only when it passes ~400 lines (§5.4). The dependency direction of SAD §11.1 is unchanged. |
| FS-D05 | `health` is a **router-only package** at `app/modules/health/` and is **not counted** as one of the 17 business modules. | API §29.1 lists `health/router.py`; SAD §9.5 has no `health` module. | It owns no data and has no public interface; it only reads the status of PostgreSQL, MongoDB and MinIO. |
| FS-D06 | The generated API types live at **`apps/web/src/lib/api/schema.d.ts`**. | SAD §12.6 uses `src/lib/api/`; API §28.2 writes `apps/web/lib/api/`. | All frontend source lives under `src/` (SAD §12.7). |
| FS-D07 | Modules that own **MongoDB collections** use `documents.py` (Pydantic models) and `mongo_repository.py`. Modules that own **PostgreSQL tables** use `models.py` (SQLAlchemy) and `repository.py`. A module that owns both (only `matching`) has all four. | DB §14.1. | Makes the storage of each piece of data visible from the file name alone. |
| FS-D08 | Platform tables `idempotency_records` and `rate_limit_counters` are modelled in **`app/core/models.py`**; `background_jobs` in **`app/infra/jobsqueue/models.py`**. | DB §3.2 assigns them to "core (infra)" and "jobsqueue (infra)" without naming files. | They belong with the code that uses them (`core/idempotency.py`, `core/ratelimit.py`, `infra/jobsqueue/`). |
| FS-D09 | Backend tests are in **two places**: per-module tests in `app/modules/<m>/tests/`, and cross-cutting tests in `apps/api/tests/` (with sub-folders `api/`, `authz/`, `concurrency/`, `contract/`, `architecture/`, `mongo/`, `voice/`). | SAD §25.9 has `tests/authz/`; API §30 names `tests/api/…`. | Both are kept: `authz/` holds the object-level matrix, `api/` holds envelope, idempotency, rate-limit and projection tests. |
| FS-D10 | Frontend API call functions live **inside each feature** (`src/features/<feature>/api.ts`), not in one big `lib/api/` file. `lib/api/` holds only the shared client, generated types and error helpers. | SAD §12.7 shows only `lib/api/client.ts`. | Each feature folder then shows its own endpoints, which keeps the frontend aligned with the backend module list (§9.6). |
| FS-D11 | The repository-root **`infra/`** folder (deployment files) and the backend **`apps/api/app/infra/`** package (adapter code) keep their names. | Possible confusion between the two. | They are never imported from each other, and each path is unambiguous from its parent. Every mention in docs uses the full path. |

---

## 3. The whole repository at a glance

One Git repository (monorepo) **[SAD 11.10]**. Folders marked **[NEW]** were not in the SAD sketch.

```text
workly/
├── README.md                         Quick start, demo script, links to docs
├── CHANGELOG.md                      Release notes, one section per tag
├── CONTRIBUTING.md            [NEW]  Branching, commit style, PR checklist, Definition of Done
├── LICENSE                    [NEW]  Licence (or "All rights reserved" for the academic project)
├── Makefile                   [NEW]  Short aliases: make up, make test, make migrate, make seed …
├── docker-compose.yml                Full local/demo stack (§11.2)
├── docker-compose.override.example.yml [NEW] Developer overrides (hot reload, exposed ports)
├── .env.example                      Every environment variable with safe local defaults
├── .gitignore
├── .gitattributes             [NEW]  Line endings (LF), binary markers for audio fixtures
├── .editorconfig              [NEW]  Indentation and charset rules for every editor
├── .pre-commit-config.yaml    [NEW]  ruff, prettier, eslint, gitleaks before each commit
│
├── apps/
│   ├── api/                          FastAPI backend (§5–§8)
│   └── web/                          Next.js frontend (§9–§10)
│
├── infra/                            Deployment and operations files (§11)
│   ├── Caddyfile
│   ├── db/init/
│   ├── mongo/
│   ├── minio/                 [NEW]
│   └── scripts/
│
├── docs/                             Project documentation (§12)
│   ├── architecture/
│   ├── adr/
│   ├── api/
│   ├── runbooks/
│   ├── guides/                [NEW]
│   ├── report/                [NEW]
│   └── diagrams/              [NEW]
│
├── scripts/                   [NEW]  Developer helper scripts (§13.2)
├── load/                             k6 load tests (§13.3)
│
└── .github/
    ├── workflows/
    │   ├── ci.yml                    Lint, test, contract, e2e, security, build (SAD 23.11)
    │   └── nightly.yml        [NEW]  Lighthouse and slow tests
    ├── pull_request_template.md [NEW]
    └── CODEOWNERS             [NEW]  Who reviews which folder (SAD 7.1 ownership)
```

**What is deliberately absent**

- No `packages/` or shared-library folder. The only thing shared between frontend and backend is the OpenAPI contract, which is generated (§9.5). A monorepo tool (Turborepo, Nx) is not needed for two apps.
- No `services/` folder. Workly is one backend deployable (modular monolith, SAD ADR-001), run as two processes (`api` and `worker`) from the same image.
- No Kubernetes, Terraform or Helm folders. Deployment is Docker Compose (SAD ADR-024).

---

## 4. Root files

| File | Purpose | Notes |
|---|---|---|
| `README.md` | First thing anyone reads. Sections: What Workly is (3 lines) · Prerequisites (Docker, Node, Python versions) · Quick start (`cp .env.example .env && docker compose up`) · Demo accounts and demo script · Links to `docs/` · Team and ownership. | Keep under two screens. Detail goes in `docs/guides/`. |
| `CHANGELOG.md` | One section per tagged release, newest first: Added / Changed / Fixed / Removed. | Updated in the release PR (SAD 11.13 documentation set). |
| `CONTRIBUTING.md` **[NEW]** | Branch naming (§14.7), commit message format, how to run checks locally, the per-feature Definition of Done (SAD 25.13), the PR checklist. | Linked from the PR template. |
| `Makefile` **[NEW]** | One-word commands so nobody has to remember long ones. Each target has a `## comment` and `make help` prints them. | Targets: `up`, `down`, `logs`, `migrate`, `seed`, `demo-reset`, `test-api`, `test-web`, `e2e`, `lint`, `fmt`, `openapi`, `types`. Each target only calls a script or a documented command; no logic in the Makefile. |
| `docker-compose.yml` | Brings up the whole system with one command (§11.2). | Never contains secrets; reads them from `.env`. |
| `docker-compose.override.example.yml` **[NEW]** | Copy to `docker-compose.override.yml` (git-ignored) to mount source folders for hot reload and expose database ports to the host. | Compose loads the override file automatically. |
| `.env.example` | Every variable from SAD 23.10 and DB 15.2, grouped by service, each with a one-line comment and a safe local value. | `.env` is git-ignored. A CI check fails if a `Settings` field has no line here. |
| `.gitignore` | Python (`__pycache__/`, `.venv/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`), Node (`node_modules/`, `.next/`, `coverage/`, `playwright-report/`, `test-results/`), env files, `docker-compose.override.yml`, local MinIO/Whisper data. | |
| `.editorconfig` **[NEW]** | UTF-8, LF, final newline; 4 spaces for Python, 2 for TS/JSON/YAML/CSS/MD. | |
| `.pre-commit-config.yaml` **[NEW]** | Runs `ruff check --fix`, `ruff format`, `prettier`, `eslint --fix`, `gitleaks` on staged files. | Same tools as CI, so CI rarely fails on style. |

---

## 5. Backend: `apps/api/`

### 5.1 Full tree

```text
apps/api/
├── pyproject.toml                    Dependencies, ruff, mypy, pytest, coverage, import-linter config
├── uv.lock / requirements.lock       Pinned dependency versions (whichever installer the team picks)
├── Dockerfile                        One image for api, worker and migrate (multi-stage, non-root user)
├── .dockerignore
├── alembic.ini                       Alembic config; file_template = %%(rev)s_%%(slug)s (§7.1)
├── README.md                  [NEW]  Backend-only quick start: venv, run, test, add a module
│
├── migrations/                       PostgreSQL migrations (Alembic) — §7.1
│   ├── env.py                        Imports app.infra.db.registry so autogenerate sees every model
│   ├── script.py.mako                Template for new migration files (includes a docstring block)
│   └── versions/
│       └── 0001_initial.py           Creates every table in DB §5 in order
│
├── seeds/                            Seed data — §7.3
│   ├── __init__.py
│   ├── __main__.py            [NEW]  `python -m seeds catalog|demo|all`
│   ├── catalog.py                    Trades, skills, localities (Gurugram, Rohtak). All environments.
│   ├── demo.py                       Demo workers, demand users, admins, jobs, notifications. Non-production only.
│   └── data/                  [NEW]  CSV/JSON source files read by catalog.py and demo.py
│       ├── trades.json
│       ├── skills.json
│       ├── localities.json
│       └── demo_people.json
│
├── app/
│   ├── __init__.py                   Package docstring: what the backend is, link to SAD
│   ├── main.py                       create_app(): lifespan, middleware, exception handlers, routers
│   ├── worker.py                     Background worker entry point: job consumer + scheduler loop
│   ├── api_router.py          [NEW]  Builds the /api/v1 APIRouter by including every module router
│   │
│   ├── core/                         Request-level cross-cutting code (§5.2)
│   ├── infra/                        Adapters to databases and outside services (§5.3)
│   └── modules/                      The 17 business modules + health (§5.4, §6)
│
└── tests/                            Cross-cutting tests (§8)
```

### 5.2 `app/core/` — cross-cutting code used by every module

Nothing in `core/` knows about a specific business module. If a file needs to import from `app.modules`, it does not belong in `core/`.

```text
app/core/
├── __init__.py
├── config.py            Settings (pydantic-settings); validated at startup; production safety checks (SAD 11.14)
├── errors.py            AppError hierarchy (SAD 11.15) + exception handlers → error envelope (API §6)
├── schemas.py           Shared Pydantic types: StrictModel, ResponseModel, Money, LocalityRef,
│                        Distance, TrustBadge, RatingSummary, Page[T], ErrorResponse (API §8, §29.3)
├── enums.py      [NEW]  Enums used by more than one module (Locale, Currency, DemandType) (API §8.8)
├── security.py          JWT encode/decode, token hashing, constant-time compare
├── middleware.py        Body-size limit, correlation ID, security headers, request logging + stats (SAD 11.12)
├── ratelimit.py         rate_limit("name") dependency; Postgres-backed counters (API §7)
├── idempotency.py       idempotent("operation") dependency; Idempotency-Key handling (API §3.7)
├── pagination.py        Cursor encode/decode/sign; Page[T] helpers (API §3.5)
├── concurrency.py [NEW] expected_version checks → STALE_VERSION (API §3.8)
├── models.py     [NEW]  ORM models: IdempotencyRecord, RateLimitCounter (FS-D08)
├── clock.py             Injectable clock so tests can freeze time
├── ids.py               UUIDv7 generator (SAD ADR-017)
├── logging.py           structlog configuration + PII redaction processor (SAD 24.9)
└── i18n.py              Message-catalogue lookup for notification text (en, hi)
```

| File | When you open it |
|---|---|
| `config.py` | Adding an environment variable. Add the field here, a line in `.env.example`, and a row in SAD 23.10. |
| `errors.py` | Adding a new error *class*. New error *codes* are strings passed to existing classes and are listed in API §6.3. |
| `schemas.py` | A response shape is reused by two or more modules. Otherwise keep it in the module's `schemas.py`. |
| `middleware.py` | Changing the request pipeline. The order is fixed by SAD 11.12; keep a comment block at the top that lists it. |

### 5.3 `app/infra/` — adapters to databases and outside services

`infra/` contains **how** Workly talks to PostgreSQL, MongoDB, MinIO, the OTP sender and Whisper. Business modules call these through small protocols (interfaces), so a provider can be swapped without touching module code (SAD 18.1).

```text
app/infra/
├── __init__.py
├── db/                               PostgreSQL
│   ├── __init__.py
│   ├── base.py                [NEW]  DeclarativeBase, constraint naming convention, common mixins
│   │                                 (IdMixin = UUIDv7 PK, TimestampMixin, VersionMixin)
│   ├── engine.py                     Async engine + sessionmaker (pool sizes SAD 10.7)
│   ├── uow.py                        UnitOfWork: one transaction, deadlock retry, outbox writes
│   └── registry.py            [NEW]  Imports every models.py so Alembic and SQLAlchemy see all tables
│
├── mongo/                            MongoDB (DB §6, §13.2, §14)
│   ├── __init__.py
│   ├── client.py                     AsyncMongoClient factory + get_mongo() dependency
│   ├── schema_helpers.py             Reusable $jsonSchema fragments (uuid, datetime, enum)
│   ├── collections.py                Registry: collection name → (validator, indexes)
│   ├── migrate.py                    Migration runner: `python -m app.infra.mongo.migrate`
│   └── migrations/
│       ├── __init__.py               ALL_MIGRATIONS = [m0001_initial, ...] in order
│       └── m0001_initial.py          Creates all 7 collections with validators and indexes
│
├── jobsqueue/                        Database-backed job queue (SAD 10.8, 17)
│   ├── __init__.py                   Re-exports enqueue() and job_handler
│   ├── models.py                     ORM model: BackgroundJob (table background_jobs)
│   ├── enqueue.py                    enqueue(session, job_type, payload, run_at, dedupe_key)
│   ├── registry.py                   @job_handler decorator; maps job type → handler + retry policy
│   ├── consumer.py                   Polls with FOR UPDATE SKIP LOCKED, runs handlers, retries, DEAD
│   ├── scheduler.py                  Advisory-lock leader; enqueues scheduled tasks (SAD 17.9)
│   ├── schedule.py            [NEW]  The table of scheduled tasks and intervals, in one place
│   └── errors.py                     RetryableError, PermanentError
│
├── storage/                          Object storage (SAD 18.5)
│   ├── __init__.py
│   ├── base.py                       MediaStore protocol: presign_put, presign_get, delete, head
│   ├── minio_store.py                MinioMediaStore (boto3, S3 API)
│   └── local_store.py                LocalFsMediaStore (tests and offline development)
│
├── otp/                              OTP delivery (SAD 18.3, 18.11)
│   ├── __init__.py                   get_otp_sender() picks the implementation from settings
│   ├── base.py                       OtpSender protocol
│   └── mock_sender.py                MockOtpSender: writes the code to the log (local/demo only)
│
├── voice/                            Speech-to-text and field extraction (SAD 18.4, 18.10)
│   ├── __init__.py
│   ├── base.py                       Transcriber and VoiceExtractor protocols
│   ├── whisper_transcriber.py        faster-whisper, model `small`, int8 on CPU
│   ├── rules_extractor.py            Rule-based extractor (default)
│   ├── llm_extractor.py              Optional LLM extractor (off by default)
│   ├── failing_extractor.py          Always fails; used by tests and the failure demo
│   └── vocab/                 [NEW]  Trade/skill synonym lists (Hindi, Hinglish, English) for rules_extractor
│       ├── trades.yaml
│       └── numbers.yaml
│
└── images/                    [NEW]  Image processing used by media.process_image
    ├── __init__.py
    └── processor.py                  Pillow: verify type, strip EXIF, re-encode, resize, thumbnail
```

**Rule:** only `infra/` imports third-party provider SDKs (`boto3`, `faster_whisper`, `pymongo`, `PIL`). Business modules import the protocol from `infra/<x>/base.py`. An import-linter contract enforces this (SAD 25.11).

### 5.4 `app/modules/<module>/` — the standard module template

Every business module follows this template **[SAD 11.11, DB 14.1, FS-D04, FS-D07]**. Files marked *(optional)* are created only if the module needs them.

```text
app/modules/<module>/
├── __init__.py              Module docstring: responsibility, owned tables/collections, allowed dependencies
├── README.md                Module rules, state machine (if any), requirement IDs implemented
├── public.py                The ONLY import surface for other modules (SAD 9.5)
├── router.py                FastAPI APIRouter; thin handlers; one function per endpoint
├── schemas.py               Pydantic request (…In) and response (…Out / projection) models
├── service.py               Use cases; each function owns its transaction (SAD 6.4 rule 1–2)
├── domain.py                Enums, state-transition tables, pure business rules; no I/O
├── deps.py       (optional) FastAPI dependencies specific to this module (e.g. identity: current_principal)
├── models.py     (optional) SQLAlchemy ORM models — only if the module owns PostgreSQL tables
├── repository.py (optional) PostgreSQL queries; no business decisions
├── documents.py  (optional) Pydantic models of MongoDB documents — only if the module owns collections
├── mongo_repository.py (optional) MongoDB queries
├── handlers.py   (optional) Background-job handlers (@job_handler) for this module's job types
├── constants.py  (optional) Named limits and defaults that are not environment settings
└── tests/
    ├── __init__.py
    ├── conftest.py          (optional) Module-specific fixtures
    ├── test_domain.py       Pure rules and transition tables (fast, no database)
    ├── test_service.py      Use cases against real PostGIS/MongoDB (testcontainers)
    ├── test_api.py          HTTP-level: status codes, error codes, projections
    └── test_authz.py        Who may and may not call each endpoint
```

**What each file may import** (checked by import-linter, SAD 25.11):

| File | May import | Must not import |
|---|---|---|
| `domain.py` | Python standard library, `app.core.errors`, `app.core.enums` | FastAPI, SQLAlchemy, PyMongo, any other module |
| `models.py` / `documents.py` | `app.infra.db.base`, Pydantic, `domain.py` | `service.py`, `router.py` |
| `repository.py` / `mongo_repository.py` | its own `models.py` / `documents.py`, SQLAlchemy / PyMongo | other modules' models |
| `service.py` | its own `domain`, `repository`, `schemas`; **other modules' `public.py` only**; `app.infra.*` protocols; `app.core.*` | other modules' `models.py`, `repository.py`, `service.py` |
| `router.py` | its own `service.py`, `schemas.py`, `deps.py`; `app.core.*`; `app.modules.identity.deps` | `repository.py`, `models.py` directly |
| `public.py` | its own `service`, `repository`, `schemas` | nothing from `router.py` |
| `handlers.py` | its own `service`; other modules' `public.py`; `app.infra.jobsqueue` | other modules' internals |

**When a file gets too long:** if a file passes about 400 lines, turn it into a package with the same name and an `__init__.py` that re-exports the public names. Example: `admin/router.py` → `admin/routers/` (§6.3.17). Imports elsewhere do not change.

### 5.5 `app/main.py` and `app/worker.py`

| File | What it does | Comment requirements |
|---|---|---|
| `main.py` | `create_app()` builds the FastAPI app: `lifespan` (open PostgreSQL engine, MongoDB client, storage client; close on shutdown), middleware in the SAD 11.12 order, exception handlers from `core/errors.py`, `include_router(api_router, prefix="/api/v1")`, Swagger only outside production. | A comment block at the top listing the middleware order and why it is that order. |
| `api_router.py` **[NEW]** | One `APIRouter` that includes all 18 routers (17 modules + health) in the order of API §9. Keeps `main.py` short. | One line per router stating its path prefixes. |
| `worker.py` | Runs `python -m app.worker`: starts the job consumer for the `default` and `voice` queues, and the scheduler loop (leader via `pg_try_advisory_lock`). Imports every `handlers.py` so their `@job_handler` registrations run. | Docstring explains the process model (SAD 10.7) and how to run one queue only. |

---

## 6. Backend modules: the 17 packages and what lives in each

### 6.1 Summary map

This is the table to keep open while building. It maps every module to its routes, its stored data, its ORM/document classes and its background jobs. **PG** = PostgreSQL table, **Mongo** = MongoDB collection.

| # | Module package | API routes (`/api/v1` …) | API doc § | Owns (PG / Mongo) | Model classes (`models.py` / `documents.py`) | Job types handled (`handlers.py`) |
|---:|---|---|---|---|---|---|
| 1 | `identity` | `/auth/*`, `/me`, `/me/capabilities/*`, `/me/sessions/*`, `/me/deactivation` | 10 | PG: `users`, `user_capabilities`, `admin_role_grants`, `otp_challenges`, `auth_sessions` | `User`, `UserCapability`, `AdminRoleGrant`, `OtpChallenge`, `AuthSession` | `identity.purge_otp`, `identity.purge_sessions` |
| 2 | `catalog` | `/catalog/trades`, `/catalog/skills`, `/catalog/localities` | 11 | PG: `trades`, `skills`, `localities` | `Trade`, `Skill`, `Locality` | none |
| 3 | `media` | `/media/uploads`, `/media/{id}/finalize`, `/media/{id}` | 12 | PG: `media_objects` | `MediaObject` | `media.process_image`, `media.purge_expired` |
| 4 | `workers` | `/worker/profile*`, `/worker/availability`, `/worker/unavailable-ranges`, `/worker/portfolio*`, `/worker/work-history*` | 13 | PG: `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `worker_unavailable_ranges`, `worker_work_history`, `portfolio_items` | `WorkerProfile`, `WorkerTrade`, `WorkerSkill`, `WorkerAvailability`, `WorkerUnavailableRange`, `WorkerWorkHistory`, `PortfolioItem` | `worker.profile_published`, `worker.availability_changed`, `worker.expire_available_now`, `workers.expire_available_now` (scheduled) |
| 5 | `voice` | `/worker/voice-extractions*` | 14 | Mongo: `voice_extractions` | `VoiceExtractionDoc` | `voice.transcribe`, `voice.delete_audio`, `voice.abandon_stale`, `voice.purge_old` |
| 6 | `demand` | `/demand/profile` | 15 | PG: `demand_profiles` | `DemandProfile` | none |
| 7 | `jobs` | `/jobs`, `/jobs/{id}`, `/jobs/{id}/publish|close|cancel|repost|dispatch|applications` | 16 | PG: `jobs`, `job_revisions`, `job_positions`, `job_media` | `Job`, `JobRevision`, `JobPosition`, `JobMedia` | `job.published`, `job.expire`, `jobs.expire_jobs` (scheduled) |
| 8 | `matching` | `/workers/search`, `/workers/{user_id}`, `/matching/preview`, `/matching/explanations/*` | 17 | PG: `match_configs` · Mongo: `match_events` | `MatchConfig` · `MatchEventDoc` | `matching.purge_events` |
| 9 | `hiring` | `/positions/{id}/applications|offers`, `/applications*`, `/offers*`, `/assignments*` (except review) | 18 | PG: `applications`, `dispatch_rounds`, `offers`, `assignments`, `assignment_events` | `Application`, `DispatchRound`, `Offer`, `Assignment`, `AssignmentEvent` | `dispatch.round_timeout`, `assignment.completed`, `hiring.expire_pending_assignments`, `hiring.expire_offers`, `hiring.auto_confirm_completion` |
| 10 | `reviews` | `/assignments/{id}/review`, `/reviews/{id}/response`, `/users/{id}/reviews` | 19 | PG: `review_rights`, `reviews`, `review_scores`, `review_responses`, `reputation_aggregates` | `ReviewRight`, `Review`, `ReviewScore`, `ReviewResponse`, `ReputationAggregate` | `reviews.publish_due`, `reputation.refresh` |
| 11 | `verification` | `/me/verifications`, `/verification/{kind}/start` | 20 | PG: `verification_records` | `VerificationRecord` | `verification.mock_status_changed` |
| 12 | `safety` | `/blocks*`, `/reports*` | 21 | PG: `blocks`, `reports`, `report_notes` | `Block`, `Report`, `ReportNote` | `report.opened` |
| 13 | `notifications` | `/notifications*`, `/me/notification-preferences` | 22 | Mongo: `notifications`, `notification_preferences` | `NotificationDoc`, `NotificationPreferencesDoc` | `notifications.send` |
| 14 | `privacy` | `/privacy/consents`, `/privacy/requests*`, `/me/deletion-requests*` | 23, 10.12 | PG: `consent_records`, `privacy_requests` | `ConsentRecord`, `PrivacyRequest` | `privacy.execute_deletion`, `privacy.export` |
| 15 | `audit` | none (read through `/admin/audit-logs`) | — | PG: `audit_logs` | `AuditLog` | `audit.purge_expired` |
| 16 | `analytics` | `/analytics/events` | 24 | Mongo: `product_events`, `daily_metrics`, `api_request_stats` | `ProductEventDoc`, `DailyMetricsDoc`, `ApiRequestStatsDoc` | `analytics.track`, `analytics.rollup_daily`, `analytics.purge_request_stats` |
| 17 | `admin` | `/admin/*` (sub-routers per area) | 25 | none (orchestrates other modules) | none | `demo.reset` |
| — | `health` (FS-D05) | `/health/live`, `/health/ready`, `/health/dependencies` | 26 | none | none | none |
| — | `core` / `infra` | — | — | PG: `idempotency_records`, `rate_limit_counters`, `background_jobs` · Mongo: `_migrations` | `IdempotencyRecord`, `RateLimitCounter` (core/models.py), `BackgroundJob` (infra/jobsqueue/models.py) | `core.purge_idempotency`, `core.purge_ratelimits`, `jobs.purge_finished`, `jobs.reclaim_expired_leases` |

**Totals check:** 42 PostgreSQL tables and 7 MongoDB business collections + `_migrations`, matching DB §3.2.

### 6.2 Which files each module actually has

✓ = present, — = not needed. Every module has `__init__.py`, `README.md`, `public.py`, `service.py`, `domain.py` and `tests/`, so those columns are left out.

| Module | `router.py` | `schemas.py` | `models.py` | `repository.py` | `documents.py` | `mongo_repository.py` | `handlers.py` | `deps.py` | Extra files |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| identity | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | `tokens.py` (refresh rotation, reuse detection), `permissions.py` (RBAC catalogue, SAD 19.12) |
| catalog | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — |
| media | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | `upload_rules.py` (size/type limits, SAD 19.14) |
| workers | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | `completeness.py` (profile-completeness rules) |
| voice | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | — | `pipeline.py` (STT → extract → validate steps) |
| demand | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — |
| jobs | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | — |
| matching | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | `scoring.py` (component formulas, SAD 15.8), `explain.py` (SAD 15.11), `candidate_query.py` (SAD 9.6 exception, SAD 15.9), `default_config.json` (SAD 15.13) |
| hiring | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | `dispatch.py` (instant dispatch rounds, SAD 13.7), `allowed_actions.py` (API §3.9) |
| reviews | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | `reputation.py` (confidence-adjusted average, SAD 26.5) |
| verification | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | — |
| safety | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | — |
| notifications | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | — | `templates.py` (template keys → i18n message IDs, categories) |
| privacy | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | `export.py` (builds the data-export JSON), `deletion.py` (SAD 13.12 steps) |
| audit | — | ✓ | ✓ | ✓ | — | — | ✓ | — | — |
| analytics | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | — | `event_catalogue.py` (approved event names and allowed properties) |
| admin | ✓ (`routers/`) | ✓ | — | — | — | — | ✓ | — | `routers/` package (§6.3.17) |
| health | ✓ | ✓ | — | — | — | — | — | — | Only `__init__.py`, `router.py`, `schemas.py`, `tests/` |

**Note on `matching/candidate_query.py`:** SAD §9.6 writes this path as `matching/persistence/candidate_query.py`, which assumed sub-packages. With flat files (FS-D04) it is `matching/candidate_query.py`. It is the one place allowed to read other modules' tables, read-only, and it carries a comment block saying so.

### 6.3 Module details

Each entry below gives the module docstring to paste into its `__init__.py` (shortened), the public interface from SAD 9.5, and anything unusual about its files. Modules are listed in the same order as the API document.

#### 6.3.1 `identity`

- **Responsibility:** accounts, phone OTP sign-in, sessions, capabilities (`worker`, `demand`) and admin roles.
- **`public.py`:** `get_current_principal`, `require_capability`, `require_permission`, `require_recent_auth`, `revoke_all_sessions`.
- **`deps.py`:** FastAPI dependencies used by every router: `current_principal`, `require_capability(Capability.WORKER)`, `require_permission("reviews.moderate")`, `require_recent_auth()` (API §4.8). Other modules' routers import from `app.modules.identity.deps`; this is the one allowed exception to "import only `public.py`", because routers need FastAPI-shaped dependencies.
- **`tokens.py`:** access-token creation, refresh rotation with 10-second grace, reuse detection (SAD 13.13, API §4.4).
- **`permissions.py`:** the permission catalogue as an `Enum` plus the role → permissions map (SAD 19.12). Admin pages and routes refer only to these names.

#### 6.3.2 `catalog`

- **Responsibility:** read-only reference data: trades, skills, localities.
- **`public.py`:** `get_trade`, `resolve_locality`, `list_trades`.
- Seeded by `seeds/catalog.py`; no write endpoints in the MVP.

#### 6.3.3 `media`

- **Responsibility:** presigned uploads, finalisation, image processing, presigned downloads (15 minutes, API-D12), deletion.
- **`public.py`:** `create_upload`, `finalize_upload`, `presigned_get`, `schedule_delete`.
- Uses `infra/storage/` and `infra/images/`. Never returns a permanent URL.

#### 6.3.4 `workers`

- **Responsibility:** worker profile, trades and skills, availability and available-now, unavailable ranges, portfolio, self-declared work history.
- **`public.py`:** `get_public_profile`, `get_matching_projection`, `record_completed_assignment`, `recompute_work_history`, `apply_voice_suggestions`.
- **JSONB shapes:** `WorkerPreferences` and `WeeklySchedule` (DB §5.5.1–5.5.2) are Pydantic models in `schemas.py`, used both for the API and to validate the JSONB column before saving.

#### 6.3.5 `voice`

- **Responsibility:** voice-assisted onboarding: start extraction, poll status, confirm, abandon.
- **`public.py`:** `start_extraction`, `get_extraction`.
- **Storage:** MongoDB only (`documents.py`, `mongo_repository.py`). The audio file itself is a `media_objects` row owned by `media`.
- **`pipeline.py`:** the step list from SAD 18.10, each step a small function with a docstring, called by the `voice.transcribe` handler.

#### 6.3.6 `demand`

- **Responsibility:** the hiring side's profile (household or business).
- **`public.py`:** `get_public_demand_summary`, `create_default_profile` (called by `identity` when the `demand` capability is added, API-D06).

#### 6.3.7 `jobs`

- **Responsibility:** jobs, revisions, positions, job photos; publish, close, cancel, repost, expiry.
- **`public.py`:** `get_position_for_hiring`, `reserve_opening`, `release_opening`, `get_revision`, `get_job_summary`.
- **`domain.py`:** `JobStatus` transition table, `validate_for_publication` (demand-type rules, API §16), expiry defaults (API-A08).

#### 6.3.8 `matching`

- **Responsibility:** worker search, job feed ranking, match explanations, match configuration versions, match telemetry.
- **`public.py`:** `rank_workers_for_position`, `rank_jobs_for_worker`, `top_candidates_for_dispatch`.
- **Read-only rule:** never writes to other modules' tables (SAD 9.6). Writes only `match_configs` (PG) and `match_events` (Mongo, after the response, loss-tolerant).
- **`tests/test_report_table_5_1.py`:** ranking regression against the report's worked example (SAD 15.10).

#### 6.3.9 `hiring`

- **Responsibility:** applications, offers, instant dispatch rounds, assignments and their full lifecycle.
- **`public.py`:** `create_assignment_from_selection`, `is_participant`, `get_assignment_participants`, `get_assignment`.
- **`domain.py`:** the `ApplicationStatus`, `OfferStatus`, `AssignmentStatus` transition tables (SAD 13.9). Every enum value has a one-line comment saying when it is entered (SAD 11.13).
- **`allowed_actions.py`:** computes `allowed_actions` for applications, offers and assignments from state, role and time (API-D11). The frontend shows a button only when the action is listed.

#### 6.3.10 `reviews`

- **Responsibility:** review rights, blind double reviews, responses, reputation aggregates.
- **`public.py`:** `create_review_rights`, `get_reputation`.

#### 6.3.11 `verification`

- **Responsibility:** mock verification records and trust badges (labelled DEMO in the MVP).
- **`public.py`:** `get_badges`.

#### 6.3.12 `safety`

- **Responsibility:** blocks between users, reports, report notes and statements.
- **`public.py`:** `is_blocked_between`, `blocked_ids_for`.

#### 6.3.13 `notifications`

- **Responsibility:** in-app inbox and notification preferences.
- **`public.py`:** `enqueue` — writes a `notifications.send` job; never sends inline.
- **Storage:** MongoDB only. A test fails the build if `db.notifications` appears outside this folder (DB §14.1).

#### 6.3.14 `privacy`

- **Responsibility:** consent records, data export, account deletion requests.
- **`public.py`:** `has_consent`, `record_consent`.

#### 6.3.15 `audit`

- **Responsibility:** append-only audit log for privileged actions.
- **`public.py`:** `record(session, actor, action, target, reason, metadata)` — always called inside the caller's transaction (DB D-10).
- No router of its own; admins read it through `admin/routers/audit.py`.

#### 6.3.16 `analytics`

- **Responsibility:** product events, daily metric rollups, per-minute API request stats.
- **`public.py`:** `track`, `record_request_stat` (called by `core/middleware.py`; loss-tolerant).

#### 6.3.17 `admin`

- **Responsibility:** the admin API. Owns no data; every action calls another module's `public.py` and then `audit.record`.
- Because the admin API has 40 operations, its router is a package:

```text
app/modules/admin/
├── __init__.py
├── README.md
├── public.py                 Empty by design (admin is never called by other modules); kept for the rule
├── service.py                Orchestration helpers shared by sub-routers (reason validation, audit wrapper)
├── schemas.py
├── domain.py                 Reason-length rules, demo-only guards
├── handlers.py               demo.reset
├── routers/
│   ├── __init__.py           Builds admin_router = APIRouter(prefix="/admin") and includes the files below
│   ├── me.py                 GET /admin/me
│   ├── users.py              /admin/users, suspension, session revoke
│   ├── assignments.py        /admin/assignments/*, contact reveal
│   ├── jobs.py               /admin/jobs/*, /admin/job-media/*
│   ├── verification.py       /admin/verification-records/*
│   ├── reports.py            /admin/reports/*
│   ├── moderation.py         /admin/reviews/*, /admin/review-responses/*, /admin/portfolio/*, /admin/work-history/*
│   ├── metrics.py            /admin/metrics/*
│   ├── audit.py              /admin/audit-logs
│   ├── system.py             /admin/system/*
│   ├── match_configs.py      /admin/match-configs/*
│   ├── roles.py              /admin/roles/*
│   └── demo.py               /admin/demo/reset (non-production only)
└── tests/
```

---

## 7. Migrations and seed data

### 7.1 PostgreSQL: `apps/api/migrations/` (Alembic)

```text
apps/api/migrations/
├── env.py                Imports app.infra.db.registry; reads DATABASE_URL from Settings
├── script.py.mako        Template: adds a docstring block (purpose, requirement IDs, expand/contract phase)
└── versions/
    ├── 0001_initial.py
    ├── 0002_add_job_media_alt_text.py      (example of a later change)
    └── ...
```

- **File names:** `NNNN_short_description.py`, four-digit sequence, lowercase snake case. Set in `alembic.ini`: `file_template = %%(rev)s_%%(slug)s` and generate with `--rev-id 0002`.
- **One change per migration**, reviewed like code. Each file's docstring states: what changes, why, the requirement or ADR, and whether it is an *expand* or *contract* step (DB §13.1).
- **Data backfills** do not go in migrations. They are background jobs in the owning module's `handlers.py`.

### 7.2 MongoDB: `apps/api/app/infra/mongo/migrations/`

- **File names:** `mNNNN_short_description.py` (for example `m0002_add_notification_category_index.py`), each with `ID = "mNNNN_short_description"` and `async def up(db)`.
- Register the new module at the end of `ALL_MIGRATIONS` in `migrations/__init__.py`.
- Never edit an applied migration; the runner checks a checksum and fails (DB §13.2).
- Both runners are executed by the one-shot `migrate` container: `alembic upgrade head && python -m app.infra.mongo.migrate`.

### 7.3 Seeds: `apps/api/seeds/`

| File | Runs in | Writes |
|---|---|---|
| `catalog.py` | All environments | `trades`, `skills`, `localities` (PostgreSQL) from `data/*.json` |
| `demo.py` | Non-production only (refuses to run if `ENV=production`) | Demo users, profiles, jobs, assignments (PostgreSQL, all `is_demo = true`); demo notifications and one finished voice extraction (MongoDB) |
| `__main__.py` **[NEW]** | — | CLI: `python -m seeds catalog`, `python -m seeds demo`, `python -m seeds all` |
| `data/` **[NEW]** | — | Source data as JSON so non-developers can edit trade names and translations without touching Python |

---

## 8. Backend tests

### 8.1 Layout

```text
apps/api/
├── app/modules/<m>/tests/            Per-module: domain, service, API, authz (§5.4)
└── tests/
    ├── __init__.py
    ├── conftest.py                   Testcontainers PostGIS + MongoDB (session scope), per-test rollback,
    │                                 frozen clock, authenticated client fixtures per role
    ├── factories.py                  Builders: make_user, make_worker, make_job, make_assignment …
    ├── api/                          Cross-module HTTP contract tests (API §30)
    │   ├── test_errors.py            Every 4xx/5xx matches ErrorResponse; 500 hides stack traces
    │   ├── test_idempotency.py       Replay, key reuse, in-progress
    │   ├── test_ratelimits.py        Limits hit exactly at N+1; Retry-After set
    │   ├── test_refresh.py           Refresh rotation and reuse detection
    │   ├── test_projections.py       No phone / coordinates / address in public projections
    │   ├── test_admin_audit.py       Every admin write leaves one audit row
    │   └── test_mongo_degraded.py    MongoDB down → core marketplace still works
    ├── authz/
    │   └── test_object_level_matrix.py   Every {id} route × a foreign user → 404
    ├── concurrency/
    │   ├── test_final_opening.py         20 parallel selects on 1 opening → exactly 1 success
    │   ├── test_dispatch_accept_race.py
    │   └── test_duplicate_review.py
    ├── contract/                     Provider fakes: OTP timeout, STT failure, bad extractor output
    ├── mongo/                 [NEW]  Validator tests for every collection (DB §14.4)
    ├── jobs/                  [NEW]  Handler idempotency: run each handler twice → same result
    ├── voice/
    │   └── fixtures/                 Consented sample recordings + expected fields (.wav, .json)
    └── architecture/
        ├── test_module_boundaries.py     import-linter contracts run as a test
        ├── test_no_orm_in_responses.py
        ├── test_handlers_declare_retry.py
        └── test_lists_paginate.py
```

### 8.2 Which folder a test goes in

| The test checks… | Put it in |
|---|---|
| A rule or state transition of one module, no database | `app/modules/<m>/tests/test_domain.py` |
| A use case of one module with a real database | `app/modules/<m>/tests/test_service.py` |
| One module's endpoints (status, errors, response shape) | `app/modules/<m>/tests/test_api.py` |
| Who may call one module's endpoints | `app/modules/<m>/tests/test_authz.py` |
| A rule that applies to **every** route or module | `tests/api/`, `tests/authz/` or `tests/architecture/` |
| A race between parallel requests | `tests/concurrency/` |
| Behaviour when an outside provider misbehaves | `tests/contract/` |

---

## 9. Frontend: `apps/web/`

### 9.1 Full tree

```text
apps/web/
├── package.json                      Scripts: dev, build, start, lint, typecheck, test, e2e, gen:api
├── package-lock.json (or pnpm-lock.yaml)
├── next.config.ts                    output: "standalone"; security headers (SAD 19.13); next-intl plugin
├── tailwind.config.ts                Design tokens: colours, radii, spacing, breakpoints, shadows
├── postcss.config.mjs
├── tsconfig.json                     strict: true; path alias @/* → src/*
├── eslint.config.mjs
├── .prettierrc
├── vitest.config.ts
├── playwright.config.ts              Viewports: 360×800, 390×844, 768×1024, 1440×900 (SAD 12.9)
├── Dockerfile                        Multi-stage; runs the standalone server as non-root
├── .dockerignore
├── README.md                  [NEW]  Frontend quick start; how to run against MSW mocks
│
├── messages/                         Translation catalogues (next-intl)
│   ├── en.json
│   └── hi.json
│
├── public/                           Static files served as-is
│   ├── favicon.ico
│   ├── icons/                        App icons (PWA-ready sizes)
│   ├── images/                       Landing-page illustrations
│   └── mockServiceWorker.js          Generated by MSW (development only)
│
├── e2e/                              Playwright end-to-end specs (§10)
│
└── src/
    ├── middleware.ts                 next-intl locale detection + redirect to /en or /hi
    ├── i18n/
    │   ├── routing.ts                Supported locales (en, hi), default locale
    │   └── request.ts                Loads the right messages/*.json per request
    ├── app/                          Routes (Next.js App Router) — §9.2
    ├── components/                   Shared UI — §9.3
    ├── features/                     One folder per feature — §9.4
    ├── lib/                          Non-UI helpers — §9.5
    ├── hooks/                 [NEW]  Generic hooks not tied to a feature (useMediaQuery, useDebounce, useOnline)
    ├── providers/             [NEW]  QueryProvider, MotionProvider (MotionConfig reducedMotion="user"),
    │                                 IntlProvider, SessionProvider, ToastProvider
    ├── styles/                [NEW]
    │   └── globals.css               Tailwind layers, CSS variables, reduced-motion overrides, keyframes
    ├── types/                 [NEW]  Hand-written shared TS types not covered by schema.d.ts
    └── mocks/                        MSW handlers and fixtures (built from API document examples)
        ├── browser.ts
        ├── server.ts                 For Vitest
        ├── handlers/                 One file per backend module: identity.ts, jobs.ts, hiring.ts …
        └── fixtures/                 JSON copied from API document examples
```

### 9.2 `src/app/` — every route

Route folders use **kebab-case** and match the URLs in SAD 12.8 exactly. Route groups in parentheses do not appear in the URL. Each route folder contains only Next.js files (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`); the actual screen is a component from `src/features/` (§9.4). This keeps routes thin, just as backend routers are thin.

```text
src/app/
├── layout.tsx                        Root: <html lang>, fonts, global CSS
├── not-found.tsx
└── [locale]/
    ├── layout.tsx                    Providers (§9.1), locale messages
    │
    ├── (public)/                     Server-rendered, no sign-in needed
    │   ├── layout.tsx                Public header + footer
    │   ├── page.tsx                  /            Landing page (hero animation, whileInView)
    │   ├── sign-in/page.tsx          /sign-in
    │   ├── register/page.tsx         /register
    │   ├── verify-otp/page.tsx       /verify-otp
    │   └── policies/[policy]/page.tsx  /policies/privacy, /policies/terms …
    │
    ├── (marketplace)/                Authenticated shell: bottom nav (mobile) / sidebar (desktop)
    │   ├── layout.tsx                AppShell + AnimatePresence page transition + session guard
    │   ├── template.tsx              Re-mounts on navigation so the page-enter animation plays
    │   │
    │   ├── worker/                   Requires `worker` capability
    │   │   ├── layout.tsx            <RequireCapability cap="worker">
    │   │   ├── onboarding/page.tsx           Manual + voice onboarding
    │   │   ├── dashboard/page.tsx
    │   │   ├── profile/page.tsx
    │   │   ├── profile/preview/page.tsx
    │   │   ├── availability/page.tsx  [NEW]  Weekly schedule + unavailable ranges (API §13.7–13.10)
    │   │   ├── portfolio/page.tsx
    │   │   ├── work-history/page.tsx  [NEW]  Self-declared prior work (API §13.15–13.17)
    │   │   ├── jobs/page.tsx                 Job feed
    │   │   ├── jobs/[jobId]/page.tsx         Job detail + apply
    │   │   ├── applications/page.tsx         My applications + offers
    │   │   ├── offers/[offerId]/page.tsx [NEW] Offer detail (accept / decline)
    │   │   ├── assignments/page.tsx
    │   │   ├── assignments/[assignmentId]/page.tsx [NEW] Status timeline, actions, contact
    │   │   └── reviews/page.tsx
    │   │
    │   ├── hire/                     Requires `demand` capability
    │   │   ├── layout.tsx            <RequireCapability cap="demand">
    │   │   ├── dashboard/page.tsx
    │   │   ├── profile/page.tsx       [NEW]  Demand profile (API §15)
    │   │   ├── workers/page.tsx              Worker search: filters, list, map
    │   │   ├── workers/[workerId]/page.tsx   Public worker profile + send offer
    │   │   ├── jobs/page.tsx                 My jobs
    │   │   ├── jobs/new/page.tsx             Post a job (multi-step form)
    │   │   ├── jobs/[jobId]/page.tsx         Job detail + edit
    │   │   ├── jobs/[jobId]/candidates/page.tsx  Applicants: shortlist / reject / select
    │   │   ├── jobs/[jobId]/dispatch/page.tsx    Instant dispatch "radar"
    │   │   ├── assignments/page.tsx
    │   │   └── assignments/[assignmentId]/page.tsx [NEW]
    │   │
    │   ├── notifications/page.tsx            Inbox
    │   ├── reports/page.tsx                  My reports
    │   ├── reports/[reportId]/page.tsx [NEW] Report detail + statement
    │   └── settings/
    │       ├── page.tsx                      Settings index
    │       ├── account/page.tsx       [NEW]  Name, language, capabilities, deactivation
    │       ├── sessions/page.tsx      [NEW]  Active sessions, revoke
    │       ├── notifications/page.tsx [NEW]  Notification preferences
    │       ├── verification/page.tsx  [NEW]  My verifications (DEMO)
    │       ├── blocked-users/page.tsx [NEW]  Blocks
    │       └── privacy/page.tsx       [NEW]  Consents, data export, deletion request
    │
    └── admin/                        Separate shell and bundle (SAD 12.4); each page checks its permission
        ├── layout.tsx                AdminShell (sidebar, tables) + <RequirePermission>
        ├── page.tsx                  /admin overview cards
        ├── users/page.tsx
        ├── users/[userId]/page.tsx
        ├── jobs/page.tsx
        ├── jobs/[jobId]/page.tsx
        ├── verification/page.tsx
        ├── reviews/page.tsx
        ├── reports/page.tsx
        ├── reports/[reportId]/page.tsx
        ├── analytics/page.tsx
        ├── audit/page.tsx
        ├── system/page.tsx
        ├── match-configs/page.tsx  [NEW]
        └── roles/page.tsx
```

Pages marked **[NEW]** are routes for endpoints that the API document added and SAD 12.8 does not yet list (see §18).

### 9.3 `src/components/` — shared UI used by more than one feature

```text
src/components/
├── ui/              Primitives styled with Tailwind on top of Radix:
│                    Button, Input, Textarea, Select, Checkbox, Switch, RadioGroup, Dialog, Sheet,
│                    Popover, Tooltip, Toast, Tabs, Badge, Avatar, Card, Skeleton, Spinner,
│                    EmptyState, ErrorState, ConfirmDialog (with required reason), Pagination
├── motion/          Animation building blocks (SAD 12.10)
│   ├── tokens.ts             duration, ease, spring, stagger values — the only place numbers live
│   ├── FadeIn.tsx
│   ├── StaggerList.tsx
│   ├── PageTransition.tsx
│   ├── AnimatedNumber.tsx
│   ├── Pulse.tsx
│   ├── CheckmarkDraw.tsx
│   ├── RadarRings.tsx         Instant-dispatch pulse rings (CSS keyframes)
│   └── useReducedMotionSafe.ts
├── domain/          Workly-specific display components reused across features:
│                    WorkerCard, JobCard, PositionCard, AssignmentCard, TrustBadge, MatchReasons,
│                    ScoreBar, RatingStars, RatingInput, StatusTimeline, CompensationInput, MoneyText,
│                    TradeSelect, LocalitySelect, AvailabilityToggle, DistanceText
├── layout/          AppShell, AdminShell, BottomNav, SideNav, TopBar, RoleSwitcher, LanguageSwitcher
└── map/             Leaflet wrappers loaded with next/dynamic (ssr: false): WorkerMap, RadiusCircle
```

**Rule:** if a component is used by only one feature, it lives in that feature's `components/` folder. Move it to `src/components/` the second time another feature needs it.

### 9.4 `src/features/` — one folder per feature

Each feature is a self-contained slice: its screens, its API calls, its hooks and its validation.

```text
src/features/<feature>/
├── index.ts                 Public exports of the feature (screens and hooks other code may use)
├── api.ts                   Typed functions that call the backend (FS-D10), using lib/api/client.ts
├── hooks.ts                 TanStack Query hooks: useXQuery, useXMutation (+ cache keys)
├── query-keys.ts            Query-key factory for this feature (so invalidation is consistent)
├── schema.ts                Zod schemas for this feature's forms
├── components/              Screen components and pieces used only here (PascalCase.tsx)
└── __tests__/               Vitest tests for this feature
```

### 9.5 `src/lib/` — non-UI helpers

```text
src/lib/
├── api/
│   ├── client.ts            fetch wrapper: base URL, access token, refresh-on-401 once, correlation ID,
│   │                        Idempotency-Key header for commands
│   ├── schema.d.ts          GENERATED from docs/api/openapi.json — never edit by hand (FS-D06)
│   ├── errors.ts            ApiError class; maps error codes to i18n messages and field errors
│   └── idempotency.ts       Creates and remembers an Idempotency-Key per user action
├── auth/
│   ├── session-store.ts     Access token in memory only (SAD 12.5); current principal
│   ├── refresh.ts           Single-flight refresh using the HttpOnly cookie
│   ├── RequireCapability.tsx
│   └── RequirePermission.tsx
├── format/
│   ├── money.ts             Paise → "₹1,250" (never floats)
│   ├── distance.ts
│   └── dates.ts             Display in Asia/Kolkata
├── analytics.ts             Approved events only; sends to /analytics/events
├── env.ts                   Reads and validates NEXT_PUBLIC_* variables with Zod
└── utils.ts                 cn() for class names, small pure helpers
```

### 9.6 Backend module → frontend feature map

This table is how a developer finds the frontend code for any backend module.

| Backend module | Frontend feature folder(s) | Main routes using it |
|---|---|---|
| `identity` | `features/auth`, `features/account` | `/sign-in`, `/register`, `/verify-otp`, `/settings/account`, `/settings/sessions` |
| `catalog` | `features/catalog` (hooks only: `useTrades`, `useSkills`, `useLocalities`) | Used by forms everywhere |
| `media` | `features/media` (`useUpload`, `ImageUploader`) | Portfolio, job photos, voice audio |
| `workers` | `features/worker-profile`, `features/availability`, `features/portfolio`, `features/work-history`, `features/onboarding` | `/worker/*` |
| `voice` | `features/voice` (recorder, level meter, review screen) | `/worker/onboarding` |
| `demand` | `features/demand-profile` | `/hire/profile` |
| `jobs` | `features/job-post`, `features/job-feed`, `features/my-jobs` | `/hire/jobs/*`, `/worker/jobs/*` |
| `matching` | `features/worker-search`, `features/match-explanations` | `/hire/workers/*` |
| `hiring` | `features/applications`, `features/offers`, `features/candidates`, `features/dispatch`, `features/assignments` | `/worker/applications`, `/hire/jobs/[jobId]/candidates`, `/hire/jobs/[jobId]/dispatch`, `*/assignments/*` |
| `reviews` | `features/reviews` | `/worker/reviews`, assignment detail |
| `verification` | `features/verification` | `/settings/verification`, trust badges |
| `safety` | `features/safety` (block button, report form) | `/reports/*`, `/settings/blocked-users` |
| `notifications` | `features/notifications` (inbox, unread badge, preferences) | `/notifications`, `/settings/notifications` |
| `privacy` | `features/privacy` | `/settings/privacy` |
| `analytics` | `lib/analytics.ts` (no feature folder) | Everywhere |
| `admin` | `features/admin-users`, `admin-jobs`, `admin-verification`, `admin-reports`, `admin-moderation`, `admin-metrics`, `admin-audit`, `admin-system`, `admin-match-configs`, `admin-roles` | `/admin/*` |
| `health` | none | — |

---

## 10. Frontend tests

```text
apps/web/
├── src/**/__tests__/*.test.tsx       Vitest + Testing Library (components and hooks)
├── src/lib/**/*.test.ts              Vitest unit tests for helpers (money, dates, client refresh)
└── e2e/
    ├── fixtures/                     Signed-in test users per role, seeded data helpers
    ├── onboarding-manual.spec.ts
    ├── onboarding-voice.spec.ts
    ├── instant-dispatch.spec.ts
    ├── project-multi-position.spec.ts
    ├── employment.spec.ts
    ├── completion-review.spec.ts
    ├── admin-moderation.spec.ts
    ├── privacy-deletion.spec.ts
    ├── keyboard-only.spec.ts
    ├── mobile-360.spec.ts
    └── reduced-motion.spec.ts  [NEW] Pages work and do not animate with prefers-reduced-motion
```

Every Playwright spec runs an `axe-core` accessibility check on each page it visits (SAD 23.11).

---

## 11. Infrastructure: `infra/` and `docker-compose.yml`

### 11.1 `infra/` tree

```text
infra/
├── README.md                  [NEW]  What each file is for and which Compose service uses it
├── Caddyfile                         Same-origin routing: / → web, /api → api; TLS (SAD 23.9)
├── db/
│   └── init/
│       └── 01-init.sql               Extensions (postgis, pg_trgm, btree_gist) + workly_app role
├── mongo/
│   └── init-users.js                 Creates workly_app, workly_migrate, workly_readonly users (DB §12.2)
├── minio/                     [NEW]
│   └── init.sh                       Creates the private workly-media bucket (replaces the inline minio-init command)
└── scripts/
    ├── demo_reset.sh                 Drops and reseeds demo data in both databases (SAD 22.11)
    ├── backup.sh                     pg_dump + mongodump + MinIO mirror (DB §15.4)
    ├── restore.sh                    Restores in the documented order
    └── wait_for.sh            [NEW]  Waits until a host:port answers (used in CI)
```

Every shell script starts with `set -euo pipefail` and a header comment: purpose, usage, required environment variables, and which runbook in `docs/runbooks/` it belongs to.

### 11.2 Docker Compose services

The `docker-compose.yml` at the repository root is the one from SAD 23.8 plus the `mongo` service and the updated `migrate` command from DB §15.1.

| Service | Built from / image | Role |
|---|---|---|
| `caddy` | `caddy:2` + `infra/Caddyfile` | Public entry point (ports 80/443) |
| `web` | `apps/web/Dockerfile` | Next.js server |
| `api` | `apps/api/Dockerfile` | `uvicorn app.main:app` |
| `worker` | `apps/api/Dockerfile` (same image) | `python -m app.worker` |
| `migrate` | `apps/api/Dockerfile` (same image) | `alembic upgrade head && python -m app.infra.mongo.migrate`, then exits |
| `db` | `postgis/postgis:16-3.4` + `infra/db/init/` | PostgreSQL |
| `mongo` | `mongo:8.0` + `infra/mongo/init-users.js` | MongoDB |
| `minio` / `minio-init` | `minio/minio`, `minio/mc` + `infra/minio/init.sh` | Object storage |

Volumes: `pgdata`, `mongodata`, `miniodata`, `whisper-models`, `caddydata`.

---

## 12. Documentation: `docs/`

```text
docs/
├── README.md                  [NEW]  Index of every document with one line each
├── architecture/
│   ├── Workly_System_Architecture_Document_v0.2.md
│   ├── Workly_Database_Design_v1.0.md
│   ├── Workly_API_Design_v1.0.md
│   └── Workly_Folder_Structure_v1.0.md       (this document)
├── adr/
│   ├── README.md                             Index table: number, title, status, date
│   ├── ADR-001-modular-monolith.md
│   ├── …
│   └── ADR-026-mongodb-for-side-effect-documents.md
├── api/
│   ├── openapi.json                          Exported by CI; diff fails the build if not committed
│   └── workly.postman_collection.json        Generated from openapi.json
├── runbooks/                                 One file per runbook in SAD 24.8
│   ├── api-database-outage.md
│   ├── otp-outage-and-abuse.md
│   ├── voice-backlog.md
│   ├── job-replay-and-dead-letters.md
│   ├── session-compromise.md
│   ├── sensitive-data-exposure.md
│   ├── database-restore.md
│   ├── admin-role-compromise.md
│   ├── migration-recovery.md
│   └── demo-reset-and-rehearsal.md
├── guides/                    [NEW]  How-to guides for the team
│   ├── local-setup.md                        Hot-reload setup, common problems
│   ├── adding-a-backend-module.md            Copy the template, register router/handlers/models
│   ├── adding-an-endpoint.md                 Doc first → schema → service → router → tests → regenerate types
│   ├── adding-a-frontend-feature.md
│   ├── writing-migrations.md                 Alembic + Mongo runner, expand/contract
│   └── animation-guidelines.md               Summary of SAD 12.10 with code examples
├── diagrams/                  [NEW]  Mermaid (.mmd) sources and exported PNG/SVG for the report
└── report/                    [NEW]  Academic project report and its assets
    └── Workly_Project-II_Report.pdf
```

The architecture documents currently live in the project's shared folder; they move into `docs/architecture/` when the repository is created.

---

## 13. CI, scripts and load tests

### 13.1 `.github/`

| File | Purpose |
|---|---|
| `workflows/ci.yml` | Jobs from SAD 23.11: `api-lint`, `api-test`, `api-contract`, `web-lint`, `web-test`, `e2e`, `security`, `build`. Uses path filters so a frontend-only change does not run backend tests. |
| `workflows/nightly.yml` **[NEW]** | Lighthouse CI against staging, slow voice tests, full k6 smoke. |
| `pull_request_template.md` **[NEW]** | Requirement ID, what changed, screenshots/GIF for UI, checklist: docs updated, tests added, OpenAPI regenerated, migration reviewed. |
| `CODEOWNERS` **[NEW]** | Maps folders to owners from SAD 7.1 (for example `apps/api/app/modules/hiring/` → hiring owner). |

### 13.2 `scripts/` **[NEW]**

Developer helpers, run from the repository root. `infra/scripts/` is for operating a running system; `scripts/` is for development.

```text
scripts/
├── export_openapi.py         Writes docs/api/openapi.json from create_app() without starting a server
├── gen_api_types.sh          openapi-typescript docs/api/openapi.json -o apps/web/src/lib/api/schema.d.ts
├── gen_postman.sh            Builds the Postman collection from openapi.json
├── new_module.py             Scaffolds apps/api/app/modules/<name>/ from the §5.4 template with docstrings
├── new_feature.mjs           Scaffolds apps/web/src/features/<name>/ from the §9.4 template
└── check_env_example.py      Fails if a Settings field has no line in .env.example
```

### 13.3 `load/`

```text
load/
├── README.md                 How to run against local or staging; target numbers (SAD 21.8)
├── search.js                 Worker search under load
└── select_final_opening.js   Concurrency load on the last opening
```

---

## 14. Naming conventions

### 14.1 Folders

| Where | Style | Example |
|---|---|---|
| Python packages | `snake_case`, plural for collections of things | `modules/`, `jobsqueue/`, `match_configs.py` |
| Backend module names | Short plural or domain noun, matching SAD 9.5 exactly | `workers`, `hiring`, `notifications` |
| Next.js route folders | `kebab-case`, match the URL | `verify-otp/`, `work-history/`, `[jobId]/` |
| Dynamic route segments | `[camelCaseId]` | `[jobId]`, `[assignmentId]` |
| Frontend feature folders | `kebab-case` | `worker-search/`, `job-post/`, `admin-reports/` |
| Docs and runbooks | `kebab-case.md` | `database-restore.md` |

### 14.2 Python

| Thing | Style | Example |
|---|---|---|
| Files | `snake_case.py` | `mongo_repository.py`, `candidate_query.py` |
| Classes | `PascalCase` | `WorkerProfile`, `UnitOfWork` |
| ORM models | Singular `PascalCase` of the table | table `job_positions` → `JobPosition` |
| MongoDB document models | Singular + `Doc` | `notifications` → `NotificationDoc` |
| Request schemas | `<Thing>In` or `<Verb><Thing>In` | `ApplicationIn`, `PublishJobIn` |
| Response schemas | `<Thing>Out`, or a named projection | `ApplicationOut`, `PublicWorkerProfile`, `WorkerCard` |
| Enums | `PascalCase` class, `UPPER_SNAKE` members | `AssignmentStatus.PENDING_CONFIRMATION` |
| Functions | `snake_case`, verb first | `apply_to_position`, `reserve_opening` |
| Route handler functions | Same name as the service function they call | `router.apply_to_position` → `service.apply_to_position` |
| Constants | `UPPER_SNAKE` | `NOTIFICATION_RETENTION`, `REVIEW_WINDOW` |
| Job types | `<module>.<verb_or_event>` | `notifications.send`, `assignment.completed` |
| Error codes | `UPPER_SNAKE` strings | `POSITION_ALREADY_FILLED`, `STALE_VERSION` |
| Permissions | `<area>.<action>` | `reviews.moderate`, `system.replay_jobs` |
| Tests | `test_<what>.py`, functions `test_<behaviour>` | `test_select_fails_when_position_full` |

### 14.3 Database

| Thing | Style | Example |
|---|---|---|
| PostgreSQL tables | `snake_case`, plural | `assignment_events` |
| Columns | `snake_case`; `_id` for references, `_at` for timestamps, `is_`/`has_` for booleans, `_paise` for money | `worker_user_id`, `confirmed_at`, `is_demo`, `rate_paise` |
| Constraints and indexes | Set by the naming convention in `infra/db/base.py`: `pk_<table>`, `fk_<table>_<col>_<ref>`, `uq_<table>_<cols>`, `ix_<table>_<cols>`, `ck_<table>_<name>` | `uq_applications_position_id_worker_user_id` |
| MongoDB collections | `snake_case`, plural | `voice_extractions` |
| Alembic files | `NNNN_description.py` | `0002_add_job_media_alt_text.py` |
| Mongo migration files | `mNNNN_description.py` | `m0002_add_category_index.py` |

### 14.4 TypeScript / React

| Thing | Style | Example |
|---|---|---|
| Component files | `PascalCase.tsx`, one exported component per file | `WorkerCard.tsx` |
| Hooks | `useCamelCase`, in `hooks.ts` or `useX.ts` | `useApplyToPosition` |
| Non-component modules | `kebab-case.ts` | `session-store.ts`, `query-keys.ts` |
| Types and interfaces | `PascalCase`; reuse generated names from `schema.d.ts` | `components["schemas"]["ApplicationOut"]` |
| Zod schemas | `camelCase` + `Schema` | `jobPostSchema` |
| Query keys | Array from the feature's factory | `jobKeys.detail(jobId)` |
| Translation keys | `feature.screen.element` in `messages/*.json` | `jobPost.review.submitButton` |
| API field names | `snake_case` as sent by the API (API-D01); no conversion | `job.demand_type` |
| Test files | `*.test.ts(x)` (Vitest), `*.spec.ts` (Playwright) | `money.test.ts`, `instant-dispatch.spec.ts` |

### 14.5 Environment variables

`UPPER_SNAKE`, grouped by prefix: `DATABASE_*`, `MONGO_*`, `MEDIA_S3_*`, `MINIO_*`, `JWT_*`, `OTP_*`, `VOICE_*`, `NEXT_PUBLIC_*` (the only ones the browser can see).

### 14.6 ADRs and documents

- ADRs: `ADR-0NN-kebab-title.md`, numbered in order, never renumbered. A reversed decision gets a new ADR that marks the old one "Superseded by ADR-0MM".
- Versioned design documents: `Workly_<Name>_v<major>.<minor>.md`.

### 14.7 Git

- Branches: `feat/<req-id>-short-name`, `fix/<short-name>`, `docs/<short-name>`, `chore/<short-name>`. Example: `feat/HIRE-007-final-opening-lock`.
- Commit and PR titles include the requirement ID when there is one (API §28.3).

---

## 15. File header and comment templates

The user brief asks for "proper documentation and comments". SAD 11.13 sets the rules; these are the templates to copy so every file starts the same way. `scripts/new_module.py` and `scripts/new_feature.mjs` (§13.2) generate them.

### 15.1 Backend module `__init__.py`

```python
"""Hiring module: applications, offers, instant dispatch and assignments.

Owns (PostgreSQL): applications, dispatch_rounds, offers, assignments, assignment_events.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD 9.5).
May call:         jobs, workers, reviews, safety, notifications, audit, identity, matching (SAD 9.6).
Requirements:     HIRE-001 … HIRE-015.
State machines:   ApplicationStatus, OfferStatus, AssignmentStatus in domain.py (SAD 13.9).
"""
```

### 15.2 Backend `router.py`, `service.py`, `domain.py` headers

```python
# router.py
"""HTTP routes for <module>. Thin by design: declare auth, idempotency and rate limits,
call one service function, return a response projection. No business rules here (SAD 6.4)."""

# service.py
"""Use cases for <module>. Each public function owns one transaction (`async with uow:`),
enqueues its side effects as background jobs, and commits once (SAD 6.4 rules 1–2).
Every function has a Google-style docstring: summary, requirement IDs, Args, Returns,
Raises (each AppError code), Side effects."""

# domain.py
"""Pure business rules for <module>: enums, transition tables, validation.
No I/O, no FastAPI, no SQLAlchemy — so these rules are fast to unit-test (SAD 25.11)."""
```

A complete documented use case and route are in SAD 11.13 and API §29.2; copy their style.

### 15.3 Frontend component

```tsx
/**
 * Shows one candidate application with match score and the actions the server allows.
 *
 * Endpoint: GET /jobs/{job_id}/applications (API §16.10)
 * Requirements: HIRE-002, HIRE-003
 *
 * Buttons appear only when `application.allowed_actions` lists them; the server is
 * authoritative and re-checks every action (SAD 12.3).
 */
export function CandidateCard({ application, onSelect }: CandidateCardProps) { … }
```

### 15.4 What to comment, in one list

- **Always:** module and file purpose, every public function/component (purpose, requirement IDs, errors, side effects), every enum value, every non-obvious business rule ("why"), every place that intentionally breaks a general rule (for example `candidate_query.py`).
- **Never:** comments that repeat the code, commented-out code, TODOs without an issue number.
- **Folders:** every backend module and `infra/`, `docs/guides/`, `load/` has a `README.md`.

---

## 16. "Where does this go?" quick lookup

| I am adding… | It goes in |
|---|---|
| A new endpoint | `apps/api/app/modules/<m>/router.py` + `schemas.py` + `service.py`; document it in API doc first |
| A business rule or state transition | `apps/api/app/modules/<m>/domain.py` |
| A database query | `apps/api/app/modules/<m>/repository.py` (PG) or `mongo_repository.py` (Mongo) |
| A new PostgreSQL table | `models.py` of the owning module + a new file in `apps/api/migrations/versions/` + register in `infra/db/registry.py` |
| A new MongoDB collection | `documents.py` + `mongo_repository.py` of the owning module + validator in `infra/mongo/collections.py` + a new `mNNNN_*.py` migration |
| Something another module needs from mine | A function in my module's `public.py` |
| A background job | `handlers.py` of the module that owns the data it changes; enqueue with `app.infra.jobsqueue.enqueue` |
| A scheduled task | Handler in the module's `handlers.py` + one row in `app/infra/jobsqueue/schedule.py` |
| A new environment variable | `app/core/config.py` + `.env.example` + SAD 23.10 table |
| A new error code | Raise an existing class from `app/core/errors.py` with the new code string; add it to API §6.3 |
| A new outside provider | Protocol in `app/infra/<area>/base.py` + implementation file next to it; select it in `config.py` |
| Shared request/response types | `app/core/schemas.py` (only if used by two or more modules) |
| A new page | `apps/web/src/app/[locale]/…/page.tsx` that renders a component from `src/features/<f>/` |
| A screen or form | `apps/web/src/features/<f>/components/` |
| A backend call from the frontend | `apps/web/src/features/<f>/api.ts` + hook in `hooks.ts` |
| A reusable button, dialog or input | `apps/web/src/components/ui/` |
| An animation | Use or add a component in `apps/web/src/components/motion/`; numbers only in `tokens.ts` |
| Text the user sees | A key in `apps/web/messages/en.json` and `hi.json` |
| A mocked endpoint | `apps/web/src/mocks/handlers/<backend-module>.ts` |
| A deployment or ops file | `infra/` |
| A design decision | `docs/adr/ADR-0NN-*.md` |
| An operational procedure | `docs/runbooks/` |
| A how-to for teammates | `docs/guides/` |

---

## 17. Order to create the folders

A simple order that gives a running skeleton on day one and matches the SAD 27.8 build plan. Each step ends with something that runs.

| Step | Create | Done when |
|---:|---|---|
| 1 | Root files (§4), `.github/workflows/ci.yml` with lint jobs only, `docs/` with the architecture documents | Repository builds in CI |
| 2 | `infra/` + `docker-compose.yml` with `db`, `mongo`, `minio`, `caddy` | `docker compose up` brings up the data services |
| 3 | `apps/api/` skeleton: `pyproject.toml`, `Dockerfile`, `app/main.py`, `app/core/`, `app/infra/db/`, `app/infra/mongo/`, `modules/health/`, `migrations/` | `GET /api/v1/health/ready` returns 200 through Caddy |
| 4 | `apps/web/` skeleton: Next.js app, Tailwind, providers, `components/ui/`, `components/motion/`, `components/layout/`, `(public)` routes, `lib/api/client.ts`, MSW | Landing page and sign-in screen render on mobile and desktop |
| 5 | `infra/jobsqueue/`, `app/worker.py`, then modules in the order of the SAD 27.8 twelve-week plan: `identity` → `catalog` + `workers` + `demand` → `matching` → `jobs` → `hiring` → `media` + `voice` → `reviews` + `verification` + `safety` → `admin` + `audit` + `privacy` + `notifications` + `analytics` | Each module: endpoints, tests, matching frontend feature, OpenAPI regenerated |
| 6 | `seeds/`, `infra/scripts/`, `load/`, `e2e/`, `docs/runbooks/` | Demo reset works; E2E journeys pass |

---

## 18. Changes this document requires in the SAD, DB and API documents

None of these change behaviour; they align paths and names.

| Document and section | Change |
|---|---|
| SAD §11.1 | Note that modules use flat files (FS-D04); the sub-package diagram shows the logical layers, not folders. |
| SAD §11.10 | Replace the tree with §3 of this document. |
| SAD §11.11 | Rename `app/infrastructure/` → `app/infra/` (FS-D01); move `core/db.py` → `infra/db/engine.py` + `uow.py` (FS-D02); add `infra/mongo/`, `infra/images/`, `core/models.py`, `core/schemas.py`, `api_router.py`; add `documents.py` and `mongo_repository.py` to the module template (FS-D07); add `modules/health/` (FS-D05). |
| SAD §9.6 | `matching/persistence/candidate_query.py` → `matching/candidate_query.py`. |
| SAD §12.7 | Replace with §9.1 of this document (adds `providers/`, `styles/`, `i18n/`, `hooks/`, `components/map/`, per-feature `api.ts`). |
| SAD §12.8 | Add routes for the API's [NEW] endpoints: `/worker/availability`, `/worker/work-history`, `/worker/offers/[offerId]`, `/worker/assignments/[assignmentId]`, `/hire/profile`, `/hire/assignments/[assignmentId]`, `/reports/[reportId]`, `/settings/*` sub-pages, `/admin/match-configs`. |
| SAD §25.9 | Add `tests/api/`, `tests/mongo/`, `tests/jobs/` and `e2e/reduced-motion.spec.ts`. |
| SAD §11.13 documentation set | Add `docs/guides/`, `docs/diagrams/`, `docs/report/`, `CONTRIBUTING.md`, `infra/README.md`. |
| DB §13.2 code | `from app.settings import settings` → `from app.core.config import settings` (FS-D03). |
| API §28.2 | `apps/web/lib/api/schema.d.ts` → `apps/web/src/lib/api/schema.d.ts` (FS-D06). |
| API §29.1 | Add `app/api_router.py`; replace `admin/router.py` with `admin/routers/` (§6.3.17). |
