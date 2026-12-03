# Workly System Architecture Document

**Status:** Draft — proposed MVP architecture  
**Audience:** Software architects, backend and frontend developers, DevOps engineers, QA engineers, technical reviewers, and product stakeholders  
**System:** Workly responsive web marketplace  
**Architecture baseline:** Next.js/React, Python FastAPI, REST, PostgreSQL/PostGIS, JWT sessions, Docker  
**Related document:** `Workly_Comprehensive_Documentation.md`

**Revision:** v0.2, detail pass (2 December 2026). The v0.1 text is unchanged. Every subsection numbered after the last v0.1 subsection of its section (for example 11.10 onward) is new, as are ADR-015 onward and Appendices A–C. Anything marked **[Assumption A-nn]** or **[A-nn]** is a default chosen to keep work moving and is listed in [Appendix A](#appendix-a-assumptions-and-open-decisions-register) for the team to confirm or change.  
**Sources reconciled:** `Workly_Comprehensive_Documentation.md` (product spec) and *Workly Project-II Report* (Manish & Neeraj Vats, Oct 2026). Where the two disagree, [Appendix B](#appendix-b-source-reconciliation) records which version this document follows and why.

---

## Table of Contents

1. [Purpose of a System Architecture Document](#1-purpose-of-a-system-architecture-document)
2. [Document Scope and Status](#2-document-scope-and-status)
3. [System Overview](#3-system-overview)
4. [Architectural Drivers](#4-architectural-drivers)
5. [Constraints and Assumptions](#5-constraints-and-assumptions)
6. [Architecture Principles and Decision Summary](#6-architecture-principles-and-decision-summary)
7. [Stakeholders, Viewpoints, and Concerns](#7-stakeholders-viewpoints-and-concerns)
8. [System Context and Trust Boundaries](#8-system-context-and-trust-boundaries)
9. [Logical Architecture](#9-logical-architecture)
10. [Container and Deployment Unit Architecture](#10-container-and-deployment-unit-architecture)
11. [Backend Component Architecture](#11-backend-component-architecture)
12. [Frontend and Admin Architecture](#12-frontend-and-admin-architecture)
13. [Runtime Architecture and Critical Workflows](#13-runtime-architecture-and-critical-workflows)
14. [Data Architecture and Consistency](#14-data-architecture-and-consistency)
15. [Search, Geospatial, and Matching Architecture](#15-search-geospatial-and-matching-architecture)
16. [API Architecture](#16-api-architecture)
17. [Asynchronous Processing and Domain Events](#17-asynchronous-processing-and-domain-events)
18. [External Integrations](#18-external-integrations)
19. [Security Architecture](#19-security-architecture)
20. [Privacy Architecture](#20-privacy-architecture)
21. [Scalability and Performance](#21-scalability-and-performance)
22. [Reliability, Availability, and Recovery](#22-reliability-availability-and-recovery)
23. [Deployment and Environment Architecture](#23-deployment-and-environment-architecture)
24. [Observability and Operability](#24-observability-and-operability)
25. [Architecture Verification and Testing](#25-architecture-verification-and-testing)
26. [Trade-Off Analysis](#26-trade-off-analysis)
27. [Evolution and Scalability Roadmap](#27-evolution-and-scalability-roadmap)
28. [Architecture Decision Records](#28-architecture-decision-records)
29. [Architecture Review Checklist](#29-architecture-review-checklist)
30. [Glossary](#30-glossary)
- [Appendix A. Assumptions and Open Decisions Register](#appendix-a-assumptions-and-open-decisions-register)
- [Appendix B. Source Reconciliation](#appendix-b-source-reconciliation)
- [Appendix C. Endpoint Catalogue](#appendix-c-endpoint-catalogue)

---

## 1. Purpose of a System Architecture Document

A system architecture document, often called an **SAD**, is the technical bridge between product requirements and implementation. It explains what the major parts of the system are, how they communicate, where data lives, how important workflows execute, and why the architecture was chosen.

A complete SAD normally contains:

- **Purpose, audience, and scope:** what the document covers and which release it describes.
- **System context:** users, external systems, boundaries, and major data flows.
- **Architectural drivers:** business goals, critical workflows, constraints, and quality requirements.
- **Architecture principles:** rules that guide implementation decisions.
- **Logical views:** modules, responsibilities, and dependencies.
- **Container/component views:** deployable applications, databases, workers, and storage.
- **Runtime views:** sequence diagrams for high-risk or high-value scenarios.
- **Data architecture:** ownership, models, consistency, transactions, retention, and migration concerns.
- **Interface architecture:** APIs, events, external providers, versioning, and failure contracts.
- **Security and privacy architecture:** identity, authorization, trust boundaries, sensitive data, and abuse controls.
- **Deployment architecture:** environments, runtime topology, configuration, and release flow.
- **Quality-attribute design:** performance, scalability, reliability, accessibility, maintainability, and recoverability.
- **Observability and operations:** logs, metrics, traces, alerts, backups, incident handling, and runbooks.
- **Trade-offs and alternatives:** options considered and why they were rejected or deferred.
- **Architecture Decision Records:** durable records of significant decisions and consequences.
- **Verification strategy:** tests and measurable scenarios that demonstrate the architecture works.
- **Evolution path:** how the system can grow without unnecessary immediate complexity.

The SAD is not intended to duplicate every product requirement or every database field. It should provide enough detail for teams to implement consistently, reviewers to challenge decisions, and operators to understand runtime behavior.

---

## 2. Document Scope and Status

### 2.1 In scope

This draft describes:

- The responsive Next.js web application and its worker, demand-side, and admin experiences.
- The FastAPI backend and its internal domain modules.
- PostgreSQL/PostGIS persistence and transactional behavior.
- REST APIs, authentication, authorization, and external-provider adapters.
- Voice-assisted profile creation as an asynchronous workflow.
- Search, geographic candidate retrieval, and weighted matching.
- Background processing, notifications, media, analytics, and audit flows.
- MVP deployment, scaling, resilience, security, observability, and testing.
- The path from a modular monolith to selectively separated services if needed.

### 2.2 Out of scope

- Payment, escrow, commission, ledger, or payout architecture.
- Live Aadhaar/DigiLocker or police-record integrations.
- Native mobile application architecture.
- Detailed visual design and every frontend route.
- Field-by-field database DDL.
- Provider-specific infrastructure configuration.
- Attendance, payroll, insurance, credit, training, and ONDC/e-Shram integrations.

### 2.3 Draft status

This is a proposed baseline, not a claim that the system has been implemented or benchmarked. Capacity numbers, retention windows, recovery objectives, and third-party providers require validation before production use.

### 2.4 How the v0.2 detail pass relates to the scope

Section 2.2 lists "field-by-field database DDL" and "provider-specific infrastructure configuration" as out of scope. That still holds for this document's *normative* content. The v0.2 detail pass adds reference schemas, configuration values, folder structures and code-level conventions so the two-person team can start implementing without re-deriving them. Where the two conflict:

- The **Alembic migration files** are the source of truth for the schema. Section 14.9 is the starting design they are written from.
- The **`.env.example` and `docker-compose.yml` in the repository** are the source of truth for configuration. Sections 23.8–23.10 are the starting design.
- The **generated OpenAPI document** (`/api/v1/openapi.json`) is the source of truth for API contracts. Section 16 and Appendix C describe the intended contract.

When implementation diverges, update this document in the same pull request (see 25.13).

### 2.5 Release this document describes

| Item | Value |
|---|---|
| Release | Workly MVP / Project-II demonstration build |
| Delivery window | 12 weeks (see 27.8), July–December 2026 academic term |
| Team | Two developers: Manish (client, matching, voice) and Neeraj Vats (service, data, trust, privacy); integration, testing and documentation shared |
| Pilot geography | Gurugram and Rohtak demonstration localities **[Assumption A-24]** |
| Seed trades | Plumber, electrician, mason, painter, carpenter, helper (six trades, as in the prototype) |
| Languages | English and Hindi (Devanagari UI copy); Hinglish accepted as voice input **[Assumption A-30]** |
| Deployment target | Local Docker Compose for the demonstration; optional cloud deployment (23.12) **[Assumption A-06]** |

---

## 3. System Overview

Workly connects workers with households, contractors, and employers for instant, project, and employment opportunities. The architecture must support three materially different hiring speeds while preserving one worker identity, one trust model, and one consistent hiring lifecycle.

The recommended MVP architecture is a **modular monolith with asynchronous side effects**:

- A Next.js application provides public, worker, demand-side, and admin web interfaces.
- A FastAPI application exposes versioned REST endpoints and contains all core business modules.
- PostgreSQL/PostGIS is the authoritative store for transactional marketplace data and geographic queries.
- A background worker, built from the same backend codebase, handles voice processing, media work, notifications, expiry, and aggregate refreshes.
- A transactional outbox connects committed business changes to reliable asynchronous processing.
- External providers are isolated behind adapters for OTP, speech/extraction, and optional media storage.

Core hiring transactions remain synchronous and strongly consistent. Notifications, analytics, media transformations, and voice extraction are asynchronous and eventually consistent.

### 3.1 Architectural thesis

For an investor MVP, the highest architectural risk is not insufficient service decomposition. It is delivering inconsistent hiring state, leaking sensitive information, or creating so much distributed-system complexity that the team cannot demonstrate reliable end-to-end workflows.

Therefore:

> Use one well-structured backend and one authoritative transactional database until measured scaling or organizational needs justify separation.

### 3.2 Core characteristics

| Characteristic | Architectural response |
|---|---|
| Three demand types | One job model with demand-specific validation and positions |
| Multiple applicants and openings | Transactional assignment creation and fill-count enforcement |
| Local discovery | PostGIS candidate retrieval followed by weighted application scoring |
| Portable worker identity | Worker module owns one reusable profile across all job types |
| Two-sided trust | Separate verification, review, work-history, and report modules |
| Voice onboarding | Asynchronous provider workflow; extracted fields require user confirmation |
| Sensitive personal data | Purpose-specific visibility policies and protected exact location/contact data |
| Investor demonstration | Repeatable seed/reset, isolated demo environment, observable end-to-end journeys |
| Future scale | Stateless runtime, clear module boundaries, provider adapters, outbox, measured extraction path |

### 3.3 Concrete technology baseline

The v0.1 header names the baseline (Next.js/React, FastAPI, REST, PostgreSQL/PostGIS, JWT, Docker). This table fixes the supporting libraries. Pin exact versions in `pyproject.toml` / `package.json` at project setup and record them in the README; do not pin them in this document.

| Layer | Choice | Purpose | Source |
|---|---|---|---|
| Language (backend) | Python 3.12 | Runtime | Report Table 2.2 |
| Web framework | FastAPI + Uvicorn | REST API, OpenAPI generation | Report, spec |
| Validation / schemas | Pydantic v2, `pydantic-settings` | Request/response models, typed configuration | **[A-13]** |
| ORM / DB driver | SQLAlchemy 2.0 (async) + `asyncpg` | Persistence, transactions, row locks | **[A-13]** |
| Spatial ORM | GeoAlchemy2 | PostGIS `geography` columns and functions | **[A-13]** |
| Migrations | Alembic | Versioned schema changes | v0.1 §14.8 |
| Database | PostgreSQL 16 + PostGIS 3.4 (`postgis/postgis` image) | Authoritative store, spatial search, job queue | v0.1 |
| Tokens | PyJWT | Access-token signing/verification | **[A-28]** |
| Logging | `structlog` (JSON to stdout) | Structured, redacted logs | **[A-16]** |
| Images | Pillow | Re-encode, resize, strip EXIF | **[A-15]** |
| Object storage | MinIO (S3-compatible) via `boto3` | Portfolio/job images, temporary audio | **[A-07]** |
| Speech-to-text | `faster-whisper` (Whisper `small`, int8 on CPU) | Hindi/Hinglish transcription | Report §3.1 [8], **[A-04]** |
| Field extraction | `VoiceExtractor` adapter: rule-based extractor (default) and LLM extractor (optional) | Transcript → proposed profile fields | **[A-04]** |
| OTP | `OtpSender` adapter: `MockOtpSender` in MVP | Sign-in challenge delivery | Report Table 2.2, **[A-05]** |
| Frontend framework | Next.js (App Router) + React + TypeScript | Responsive web app | Report |
| Styling | Tailwind CSS | Mobile-first responsive layout | Report |
| Animation | Motion (formerly Framer Motion) | Page, list, card and state transitions | **[A-08]** |
| Server state | TanStack Query | Fetching, caching, invalidation | **[A-08]** |
| Forms | React Hook Form + Zod | Form state and client validation | **[A-08]** |
| i18n | `next-intl` | English/Hindi message catalogues | **[A-08]** |
| Maps | Leaflet + `react-leaflet`, OpenStreetMap tiles | Worker map and radius display | Report Table 2.2 |
| Reverse proxy | Caddy | TLS, same-origin routing `/` → web, `/api` → API | v0.1 §10.3 |
| Backend tests | pytest, pytest-asyncio, httpx, testcontainers (PostGIS) | Unit, integration, API, concurrency | Report, spec |
| Frontend tests | Vitest + Testing Library; Playwright + axe-core | Component, E2E, accessibility | Report (Vitest), **[A-08]** |
| API exploration | Postman collection generated from OpenAPI | Manual/API demos | Report |
| Load tests | k6 | Search and concurrency load scenarios | v0.1 §21.8 |
| CI | GitHub Actions | Lint, test, build, image publish | v0.1 §23.2 |

### 3.4 What "simple" means for this MVP

The project brief asks for an implementation "without complications". The architecture above keeps the v0.1 safety properties but chooses the least-infrastructure way to get each one:

| v0.1 requirement | Simplest implementation chosen |
|---|---|
| Reliable async side effects (outbox) | One `background_jobs` table in PostgreSQL, polled with `FOR UPDATE SKIP LOCKED`. No Redis, no Celery, no broker. |
| Singleton scheduler | A loop inside the worker process guarded by `pg_try_advisory_lock`. No separate cron service. |
| Cross-instance rate limits | A `rate_limit_counters` table with an atomic upsert. No Redis. |
| Media storage abstraction | MinIO container locally; the same S3 API works with any cloud bucket later. |
| Observability | JSON logs to stdout plus a per-minute `api_request_stats` table that feeds the admin "System" page. Prometheus/Grafana/Sentry are optional add-ons. |
| OTP | Mock sender that writes the code to the API log in local/demo only, behind the same adapter a real SMS provider would use. |
| Voice | Local Whisper for speech-to-text, rule-based extractor by default, so the demo runs with no paid API. |
| Deployment | One `docker compose up` brings up proxy, web, API, worker, database and storage. |

---

## 4. Architectural Drivers

### 4.1 Business drivers

1. Deliver a reliable investor demonstration within a constrained timeline.
2. Support instant, project, and employment hiring without separate fragmented products.
3. Make worker discovery meaningfully better than keyword-only search.
4. Establish trust without claiming verification that does not exist.
5. Keep the system modular enough for payments, native apps, and integrations later.
6. Support a controlled local pilot before wider expansion.

### 4.2 Critical functional drivers

- Mobile OTP registration and revocable sessions.
- Worker profile publication and availability expiry.
- Job posts containing one or more positions.
- Applications, offers, selection, and mutual confirmation.
- Concurrent selection of the final opening without overfilling.
- Geo-ranked worker search with explainable match reasons.
- Completion-based review eligibility and blind publication.
- Mock verification with unambiguous labels.
- Admin moderation, reports, audit, and operational dashboards.
- Consent, protected contact reveal, deletion, and retention.

### 4.3 Quality-attribute scenarios

Quality requirements are expressed as testable scenarios rather than adjectives.

| ID | Quality scenario | Proposed response measure |
|---|---|---|
| QAS-01 Performance | A demand user searches an eligible local worker dataset during normal pilot load | 95th-percentile search response below 1 second on the agreed environment |
| QAS-02 Concurrency | Two demand users attempt to fill the same final opening concurrently | Exactly one assignment succeeds; the other receives a conflict |
| QAS-03 Reliability | A notification worker fails after an assignment commits | Assignment remains committed; notification retries without duplicate business effects |
| QAS-04 Security | A worker changes a resource ID to access another user’s private draft | Server denies access and records a safe security event |
| QAS-05 Privacy | An unconfirmed user requests exact job address or phone details | API omits/denies protected values according to policy |
| QAS-06 Availability | Voice provider is unavailable during onboarding | Manual onboarding remains fully usable; voice request fails safely |
| QAS-07 Recoverability | The primary demo database must be restored before a presentation | Documented restore meets the approved RTO/RPO baseline |
| QAS-08 Maintainability | Compensation validation changes for project work | Change is localized to job domain validation and its tests |
| QAS-09 Accessibility | A keyboard-only worker completes onboarding and applies to work | No keyboard trap; visible focus and labelled controls throughout |
| QAS-10 Auditability | A moderator suppresses a review | Actor, target, reason, timestamp, and correlation ID are recorded |
| QAS-11 Scalability | API traffic exceeds one instance’s safe capacity | Additional stateless API instances can be added without session affinity |
| QAS-12 Explainability | A user questions a worker’s search position | Stored match version and safe reasons explain major ranking signals |

### 4.4 Architecture priorities

When trade-offs conflict, use this order for the MVP:

1. User safety, privacy, and authorization correctness.
2. Hiring and work-history consistency.
3. Reliable demonstrability of core workflows.
4. Maintainability and testability.
5. Performance at the agreed pilot scale.
6. Optimization for hypothetical nationwide scale.

### 4.5 Requirement-to-architecture traceability

Every **Must** requirement in the product spec maps to an owning module and to the sections of this document that design it. Use the requirement ID in docstrings, test names and pull-request titles (see 11.13).

| Requirement group (spec §7) | Owning backend module | Frontend area | Design sections |
|---|---|---|---|
| AUTH-001…009 | `identity` | `/sign-in`, `/verify-otp`, `/settings/account` | 11.2, 13.1, 13.13, 19.3, 19.10 |
| PROF-001…014 | `workers` | `/worker/onboarding`, `/worker/profile` | 11.3, 14.9, 15.3, 20.4 |
| VOICE-001…010 | `voice` (+ `media`) | `/worker/onboarding` voice step | 13.4, 18.4, 18.10, 20.5 |
| JOB-001…014 | `jobs` | `/hire/jobs/*` | 11.4, 13.2, 13.9, 14.9 |
| SRCH-001…012 | `matching` | `/hire/workers`, `/worker/jobs` | 15 (all), 21.3 |
| HIRE-001…015 | `hiring` | `/hire/jobs/[id]/candidates`, `/worker/applications`, `*/assignments` | 11.5, 13.3, 13.7–13.11 |
| REV-001…013 | `reviews` | `/worker/reviews`, `/hire/assignments` | 11.7, 13.5, 14.9 |
| TRUST-001…010 | `verification`, `safety` | Trust badges, `/reports` | 11.7, 20.2 |
| ADM-001…012 | `admin`, `audit`, `analytics` | `/admin/*` | 11.8, 12.4, 12.16, 19.12 |
| Consent/privacy (spec §17) | `privacy` | `/settings/privacy` | 20 (all) |

### 4.6 How each quality scenario will be measured

| ID | Measurement method | Tool | Owner |
|---|---|---|---|
| QAS-01 | k6 script `load/search.js`: 10,000 seeded workers, 50 virtual users, 5 minutes; read p95 from k6 summary | k6 | Neeraj |
| QAS-02 | `tests/concurrency/test_final_opening.py` fires 20 parallel selections for a 1-opening position; asserts exactly 1 success and 19 `409 POSITION_ALREADY_FILLED` | pytest + asyncio.gather | Neeraj |
| QAS-03 | Kill the worker container mid-job (`docker compose kill worker`), restart, assert one notification row per recipient | pytest integration | Neeraj |
| QAS-04 | Authorization matrix test parametrised over every `{id}` route × foreign user | pytest | Neeraj |
| QAS-05 | Snapshot test of `PublicJobSummary` and `PublicWorkerProfile` JSON; asserts no `phone`, `lat`, `lng`, `address_line` keys | pytest | Neeraj |
| QAS-06 | Set `VOICE_PROVIDER=failing` in test config; Playwright completes manual onboarding | Playwright | Manish |
| QAS-07 | Restore drill (22.10) timed with a stopwatch; result recorded in `docs/runbooks/restore-log.md` | Manual | Shared |
| QAS-08 | Review diff of a compensation-rule change; it must touch only `jobs/domain/validation.py` and its tests | Code review | Shared |
| QAS-09 | Playwright keyboard-only journey plus `@axe-core/playwright` with zero serious/critical violations | Playwright + axe | Manish |
| QAS-10 | Integration test asserts the `audit_logs` row after `POST /admin/reviews/{id}/moderation` | pytest | Neeraj |
| QAS-11 | Run `docker compose up --scale api=2` behind Caddy; repeat QAS-02 and session refresh tests | Manual + pytest | Shared |
| QAS-12 | `match_events` row stores `config_version` and component values; `GET /matching/explanations/{id}` reproduces them | pytest | Manish |

---

## 5. Constraints and Assumptions

### 5.1 Constraints

- Web MVP using the synopsis’s proposed technology baseline.
- No payment or live government-verification dependencies.
- Exact technology versions and auxiliary libraries are selected during implementation.
- External OTP and speech services may introduce latency or temporary unavailability.
- Phone and WhatsApp coordination occurs partly outside Workly.
- A small team requires operationally simple deployment and debugging.
- Real personal documents are not required for mock verification.

### 5.2 Working assumptions

1. Initial capacity planning uses one locality, up to 10,000 worker profiles, and up to 200 concurrent authenticated users; these are test inputs, not measured limits.
2. English and Hindi/Hinglish are supported, with language selection and manual alternatives.
3. A user may hold both worker and demand capabilities.
4. In-app notifications are authoritative inside Workly; SMS is primarily for OTP.
5. Media storage may begin with a controlled abstraction and move to managed object storage without changing domain ownership.
6. The MVP uses the same baseline matching weights for all demand types, with hard filters handling urgent availability; configuration can later vary by demand type.
7. Public worker location is approximate. Exact job address and phone details are participant-only at the authorized stage.
8. Admin access is role-separated, reasoned, and audited.
9. Production deployment uses managed TLS, database backup, and secret storage where available.

### 5.3 Team, schedule and environment constraints

- **Two developers**, each owning a vertical slice (see 7.1 and 27.9). Architecture must let both work in parallel without blocking: the API contract (OpenAPI) is agreed per module before UI work starts, and the frontend uses a mock API layer (MSW) until the endpoint exists.
- **Twelve weeks** of delivery (27.8). Anything not needed for the investor/viva demonstration scenario (spec §3.5) is a Should/Could and is cut first.
- **No paid services required to run the demo.** The report states the design "can be demonstrated locally without paid services". Every external dependency therefore has a free local implementation: mock OTP, local Whisper, rule-based extraction, MinIO, OpenStreetMap tiles **[A-04, A-05, A-07]**.
- **Developer machines**: the full stack must run on an 8 GB RAM laptop. Whisper `small` int8 uses about 1 GB RAM; PostgreSQL, API, worker, web and MinIO together fit in the remaining memory.
- **Existing frontend prototype**: the report (§5.1) describes a working prototype with 28 demo workers across six trades, including the matching engine and Instant dispatch. Its matching unit test (Table 5.1) becomes a regression test for the backend implementation (15.10). Whether its UI code is reused is open **[A-09]**.

### 5.4 Pointer to the assumptions register

The nine working assumptions in 5.2 remain. Additional implementation assumptions introduced by the v0.2 detail pass are numbered A-01 to A-30 and listed in Appendix A together with their default and the impact of changing them.

---

## 6. Architecture Principles and Decision Summary

### 6.1 Principles

- **One source of truth per concept:** assignments, reviews, profiles, and verification each have one owning module.
- **Strong consistency where money-like correctness matters:** position openings, assignment state, review rights, and role grants.
- **Eventual consistency for side effects:** notifications, analytics, and non-critical aggregates.
- **Server-side authorization everywhere:** UI hiding is never a security control.
- **Explicit state machines:** no arbitrary status strings or client-directed transitions.
- **Provider isolation:** third-party APIs are adapters behind stable internal interfaces.
- **Privacy by construction:** response models expose only approved fields for the requester’s relationship.
- **No silent automation of trust:** mock states and extracted profile data require clear labels or confirmation.
- **Measure before distributing:** add caches, queues, replicas, or services based on evidence.
- **Auditable privileged behavior:** admin mutations and sensitive data access have attributable records.

### 6.2 Decision summary

| Decision | MVP choice | Main reason |
|---|---|---|
| Service style | Modular monolith | Delivery speed with maintained domain boundaries |
| API style | Versioned synchronous REST for core commands/queries | Simple contracts and testability |
| Primary datastore | PostgreSQL with PostGIS | Transactions plus geographic querying |
| Backend scaling | Stateless FastAPI instances | Horizontal scaling without session affinity |
| Authentication | Short-lived JWT access plus rotating refresh sessions | Revocable web sessions and stateless API authorization |
| Authorization | Central policy enforcement plus domain checks | Prevent role-only and object-ownership mistakes |
| Background work | Same-code worker with persisted jobs and transactional outbox | Reliable side effects without premature broker infrastructure |
| Voice workflow | Asynchronous and advisory | Provider latency must not block profile editing |
| Matching | PostGIS retrieval plus application scoring | Efficient locality filtering and transparent weight logic |
| Media | Storage abstraction with generated keys | Avoid coupling domain records to a provider |
| Admin | Separate authorized area using the same domain APIs/services | Consistent rules without a second uncontrolled backend |
| Analytics | Minimal approved events and aggregates | Operational insight without indiscriminate PII collection |

### 6.3 Implementation decisions added in v0.2

These extend the 6.2 summary with the concrete choices this detail pass makes. Each has a draft ADR in Section 28 (ADR-015 onward).

| Decision | MVP choice | Main reason | ADR |
|---|---|---|---|
| Persistence stack | SQLAlchemy 2.0 async + asyncpg + GeoAlchemy2 + Alembic | Mature, typed, first-class PostGIS and row locking | ADR-015 |
| Job queue transport | `background_jobs` table + `SKIP LOCKED` polling | Implements v0.1 outbox with zero extra infrastructure | ADR-016 |
| Identifiers | UUIDv7 generated in the application | Non-guessable, time-ordered (good index locality) | ADR-017 |
| Money | Integer paise (`BIGINT`) with `INR` currency | Exact arithmetic; spec §13.1 forbids floats | ADR-017 |
| Instant dispatch | Notify top 5; first worker to accept is assigned; one radius widening; then ranked-list fallback | Matches the report's designed behaviour | ADR-018 |
| Opening allocation | Reserve at selection/acceptance; release on confirmation deadline expiry | Resolves the open policy in v0.1 §13.3 | ADR-019 |
| Voice pipeline | Local Whisper + pluggable extractor (rule-based default) | Free to run, provider-independent | ADR-020 |
| OTP in MVP | Mock sender behind `OtpSender` | Report specifies mock OTP; no SMS cost | ADR-021 |
| Frontend stack | Next.js App Router + Tailwind + Motion + TanStack Query | Responsive and animated with little custom code | ADR-022 |
| Browser session | Access token in memory; refresh token in HttpOnly cookie scoped to `/api/v1/auth` | Implements v0.1 §12.5 and §19.3 | ADR-023 |
| Local deployment | Docker Compose with Caddy, MinIO and PostGIS | One command brings up the whole system | ADR-024 |

### 6.4 Coding principles for this codebase

These turn the 6.1 architecture principles into day-to-day rules.

1. **One use case = one application-service function.** Route handlers parse the request, call one service function and map the result. No business logic lives in routers.
2. **The service function owns the transaction.** It opens `async with uow:` (unit of work), does all writes and enqueues jobs, and commits once.
3. **State changes only through the domain transition table.** `assignment.transition_to(CONFIRMED, actor)` raises `InvalidTransition` if the move is not in the table (13.9).
4. **Every module exposes a small `public.py`.** Other modules may import only from it. A test (25.3) fails the build if a module imports another module's `models.py` or `repository.py`.
5. **Explicit response schemas.** Never return an ORM object from a route. Each route declares `response_model=` with a projection from 20.3.
6. **Comment the "why", not the "what".** Docstrings cite the requirement ID; inline comments explain business rules and non-obvious decisions (11.13).
7. **No magic numbers.** Timeouts, weights, limits and windows come from `Settings` or the versioned match configuration.

---

## 7. Stakeholders, Viewpoints, and Concerns

| Stakeholder | Primary concerns | Relevant views |
|---|---|---|
| Worker | Simple onboarding, availability, relevant work, privacy, fair reputation | Context, runtime, frontend, privacy |
| Customer/employer | Fast discovery, correct candidate state, reliable hiring, contact access | Matching, hiring workflow, API |
| Product owner | MVP scope, feature evolution, measurable outcomes | Drivers, module map, roadmap |
| Backend developer | Module boundaries, transactions, APIs, provider behavior | Logical, component, data, runtime |
| Frontend developer | Session behavior, state contracts, errors, accessibility | Frontend, API, runtime |
| QA engineer | Test seams, concurrency, provider failure, release verification | Verification, reliability, API |
| DevOps/SRE | Deployment, scaling, secrets, metrics, recovery | Container, deployment, observability |
| Security/privacy reviewer | Trust boundaries, exposure, abuse, retention, admin power | Security, privacy, data |
| Investor/reviewer | Credible architecture and realistic growth path | Overview, decisions, trade-offs, evolution |
| Admin/operator | Moderation, support, audit, actionable system health | Admin, analytics, operations |

### 7.1 Ownership of architecture areas within the team

Based on the report's work division (Table 4.2). "Reviewer" is the person who must approve pull requests that touch the area.

| Area | Primary owner | Reviewer | Notes |
|---|---|---|---|
| Next.js app shell, design system, animation, accessibility | Manish | Neeraj | Includes responsive layouts (12.9) and motion system (12.10) |
| Maps (Leaflet), worker/job search UI | Manish | Neeraj | Consumes `/workers/search`, `/jobs` |
| Matching engine (`matching` module, scoring, explanations) | Manish | Neeraj | Neeraj owns the PostGIS candidate query inside it |
| Instant dispatch logic | Manish | Neeraj | Uses `hiring` public interface for assignment creation |
| Voice capture UI and extraction (`voice` module) | Manish | Neeraj | Neeraj owns storage of confirmed profile fields |
| FastAPI skeleton, `core/` cross-cutting code | Neeraj | Manish | Middleware, errors, settings, DB session |
| Data model, Alembic migrations, indexes | Neeraj | Manish | |
| `identity` (OTP, JWT, sessions, RBAC) | Neeraj | Manish | |
| `jobs`, `hiring` | Neeraj | Manish | Concurrency invariant tests are Neeraj's |
| `reviews`, `verification`, `safety`, `privacy`, `audit` | Neeraj | Manish | Manish owns the rating and badge screens |
| `admin`, `analytics` backend | Neeraj | Manish | Manish owns `/admin/*` screens |
| Docker Compose, CI, demo seed/reset | Shared | Shared | |
| This document, ADRs, runbooks | Shared | Shared | Update in the same PR as the behaviour change |

---

## 8. System Context and Trust Boundaries

### 8.1 Context diagram

```mermaid
flowchart LR
    Worker[Worker]
    Demand[Customer / Contractor / Employer]
    Admin[Authorized internal admin]

    subgraph Workly[Workly system]
        Web[Responsive web application]
        Core[Marketplace backend]
        Data[(Transactional and geographic data)]
        Jobs[Background processing]
    end

    OTP[Mobile OTP provider]
    Voice[Speech-to-text and profile-extraction provider]
    Media[(Object/media storage)]
    Phone[Phone and WhatsApp applications]

    Worker --> Web
    Demand --> Web
    Admin --> Web
    Web --> Core
    Core --> Data
    Core --> Jobs
    Core --> OTP
    Jobs --> Voice
    Core --> Media
    Jobs --> Media
    Web --> Phone
```

### 8.2 External actors and systems

| Actor/system | Interaction | Workly dependency |
|---|---|---|
| Worker | Profile, availability, search, applications, assignments, reviews | Core marketplace user |
| Demand-side user | Worker search, jobs, candidates, assignments, reviews | Core marketplace user |
| Internal admin | Moderation, reports, verification, metrics, audit | Privileged user with restricted permissions |
| OTP provider | Delivers one-time authentication codes | Required for new sign-in/registration, not existing authenticated reads |
| Speech/extraction provider | Converts consented audio to proposed profile fields | Optional assisted-onboarding dependency |
| Object/media storage | Stores portfolio and job media | Degraded media only if unavailable; core text workflows continue |
| Phone/WhatsApp | External communication through user device | Not controlled or monitored by Workly |
| Deployment observability | Receives safe logs, metrics, and alerts | Operational dependency, not business source of truth |

### 8.3 Trust boundaries

1. **Browser ↔ Workly edge:** untrusted device/network to TLS-protected application entry.
2. **Web ↔ API:** authenticated requests still require schema and authorization validation.
3. **API ↔ database:** privileged internal access using least-privilege credentials.
4. **API/worker ↔ external providers:** data leaves Workly only under the documented purpose and consent.
5. **Ordinary user ↔ admin functions:** separate permission boundary with audited actions.
6. **Public data ↔ participant data ↔ private admin data:** response-level visibility boundaries.
7. **Transactional data ↔ analytics/observability:** only approved, minimized fields cross this boundary.

### 8.4 Data crossing external boundaries

| Boundary | Data sent | Prohibited by default |
|---|---|---|
| OTP provider | Destination phone number and provider-required challenge data | Profile, jobs, reviews, exact location |
| Voice provider | Consented audio and processing configuration | OTPs, tokens, unrelated profile data |
| Media storage | Generated object key and media bytes | Public database credentials or unrestricted object listing |
| Analytics | Approved event name, pseudonymous ID, safe properties | Phone, raw audio, exact coordinates, review text |
| Logs/traces | Route, correlation ID, safe identifiers, latency, outcome | Authorization headers, cookies, OTP, raw request bodies |

### 8.5 Concrete network endpoints in the MVP deployment

| From | To | Protocol / port | Purpose | Notes |
|---|---|---|---|---|
| Browser | Caddy | HTTPS 443 (HTTP 80 → redirect) | All user traffic | Local: `https://workly.localhost` with Caddy's internal CA |
| Caddy | `web` (Next.js) | HTTP 3000 | Pages, static assets | Internal Docker network only |
| Caddy | `api` (FastAPI) | HTTP 8000 | `/api/*` | Internal only; `X-Forwarded-*` headers trusted from Caddy only |
| Caddy | `minio` | HTTP 9000 | `/media/*` presigned GETs | Optional; can instead serve presigned URLs directly |
| `api`, `worker` | `db` | PostgreSQL 5432 | Data | Not published to the host in staging/prod; published on 5432 locally for tools |
| `api`, `worker` | `minio` | HTTP 9000 (S3 API) | Media put/get/delete | Bucket `workly-media`, private |
| `worker` | Local Whisper (in-process) | n/a | Transcription | Model files cached in a Docker volume |
| `worker` | LLM provider (optional) | HTTPS 443 | Field extraction | Only when `VOICE_EXTRACTOR=llm` |
| Browser | OpenStreetMap tile servers | HTTPS 443 | Map tiles | Must follow the OSM tile usage policy; switch to a hosted tile provider beyond demo scale |
| Browser | `tel:` / `https://wa.me/` | Device handlers | Call/WhatsApp | Generated only after authorization (18.12) |

### 8.6 Data classification of each flow

| Flow | Highest classification carried (see 20.2) | Encryption in transit | Logged? |
|---|---|---|---|
| Browser ↔ Caddy | Participant-protected (contact, exact address) | TLS | Access log without query strings and without cookies |
| Caddy ↔ API | Same | Plain HTTP on the private Docker network (acceptable for single-host MVP; use TLS between hosts in cloud) | Structured app logs with redaction |
| API ↔ DB | All classes | Local socket/private network; TLS required in cloud (`sslmode=require`) | Slow-query log with parameters off |
| Worker ↔ Whisper | Sensitive processing (raw audio) | In-process | Never |
| Worker ↔ LLM provider | Transcript only (no phone, no user ID) | TLS | Request ID and latency only |
| API ↔ MinIO | Public marketplace content (moderated images), sensitive processing (audio) | Private network / TLS in cloud | Object key only |

---

## 9. Logical Architecture

### 9.1 Layered module view

```mermaid
flowchart TB
    subgraph Presentation
        PublicWeb[Public web]
        WorkerWeb[Worker web]
        DemandWeb[Demand web]
        AdminWeb[Admin web]
    end

    subgraph API[API and application layer]
        AuthAPI[Authentication API]
        ProfileAPI[Profile API]
        JobAPI[Job and hiring API]
        SearchAPI[Search and matching API]
        TrustAPI[Trust and review API]
        AdminAPI[Admin and privacy API]
    end

    subgraph Domain[Domain modules]
        Identity[Identity and access]
        Profiles[Profiles and availability]
        Jobs[Jobs and positions]
        Hiring[Applications, offers, assignments]
        Matching[Search and matching]
        Trust[Verification, reviews, reports]
        Privacy[Consent and privacy]
        Notify[Notification domain]
        Analytics[Analytics projections]
    end

    subgraph Infrastructure
        Repos[Persistence repositories]
        Outbox[Outbox and background jobs]
        Providers[Provider adapters]
        Audit[Audit and observability]
    end

    Presentation --> API
    API --> Domain
    Domain --> Infrastructure
```

### 9.2 Dependency rules

- API controllers depend on application use cases, not directly on provider SDKs.
- Domain modules own business rules and state transitions.
- Repositories own query and persistence details.
- Infrastructure adapters implement internal interfaces.
- Cross-module operations go through explicit application services.
- A module must not update another module’s tables directly.
- Notifications and analytics react to committed events rather than controlling business outcomes.
- Admin operations call the same domain invariants as ordinary operations, with additional privileged policies.

### 9.3 Domain ownership

| Domain concept | Owning module | Readers/consumers |
|---|---|---|
| Account, phone verification, sessions, roles | Identity and access | Every authenticated module |
| Worker profile, trade links, publication | Worker profiles | Search, jobs, trust, admin |
| Availability and available-now expiry | Availability | Matching, profile display |
| Job, revision, position, publication | Jobs | Search, hiring, admin |
| Application, offer, assignment | Hiring | Reviews, notifications, admin |
| Match score and explanation | Matching | Worker/job search UI, analytics |
| Verification state | Verification | Profile display, matching filters, admin |
| Review right and publication | Reviews | Profiles, matching, admin |
| Block and report | Safety | Search eligibility, hiring, admin |
| Consent and privacy request | Privacy | Profile, voice, notifications, admin |
| Audit event | Audit | Authorized admin and security operations |
| Notification delivery | Notifications | Web inbox and delivery adapters |
| Match/product aggregates | Analytics | Admin dashboard and evaluation |

### 9.4 Module boundary example

When an assignment is completed:

1. The API calls the **Hiring** application service.
2. Hiring validates participant authorization and the assignment state machine.
3. Hiring commits completion, creates review rights through the Reviews application interface, and writes an outbox event in one coordinated transaction.
4. Notifications consume the committed event.
5. Analytics consumes or derives an aggregate.
6. Profiles update completed-work projections through an explicit interface or reliable event.

Hiring does not send emails, update dashboard counters, or call a speech provider inside the request transaction.

### 9.5 Module catalogue and public interfaces

Each backend module is a Python package under `apps/api/app/modules/`. The functions below are the module's `public.py`: the only things other modules may call. Signatures are illustrative and use type hints only to show intent.

| Module package | Owns tables (14.9) | Public interface (called by other modules) |
|---|---|---|
| `identity` | `users`, `user_capabilities`, `admin_role_grants`, `otp_challenges`, `auth_sessions` | `get_current_principal(token) -> Principal`; `require_capability(principal, cap)`; `require_permission(principal, perm)`; `require_recent_auth(principal, within=timedelta(minutes=10))`; `revoke_all_sessions(user_id, reason)` |
| `workers` | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `portfolio_items` | `get_public_profile(worker_id, viewer) -> PublicWorkerProfile`; `get_matching_projection(worker_ids) -> list[WorkerMatchRow]`; `record_completed_assignment(worker_id, assignment_id)`; `apply_voice_suggestions(user_id, extraction_id)` (returns draft only) |
| `demand` | `demand_profiles` | `get_public_demand_summary(user_id) -> DemandSummary` |
| `catalog` | `trades`, `skills`, `localities` | `get_trade(code)`; `resolve_locality(locality_id) -> Locality`; `list_trades(locale)` |
| `jobs` | `jobs`, `job_revisions`, `job_positions` | `get_position_for_hiring(position_id) -> PositionView`; `reserve_opening(session, position_id) -> bool`; `release_opening(session, position_id)`; `get_revision(revision_id)` |
| `hiring` | `applications`, `offers`, `assignments`, `assignment_events`, `dispatch_rounds` | `create_assignment_from_selection(...)`; `is_participant(user_id, assignment_id) -> bool`; `get_assignment_participants(assignment_id)` |
| `matching` | `match_configs`, `match_events` | `rank_workers_for_position(position_id, viewer, filters) -> RankedPage`; `rank_jobs_for_worker(worker_id, filters) -> RankedPage`; `top_candidates_for_dispatch(position_id, limit, radius_m, exclude) -> list[WorkerId]` |
| `verification` | `verification_records` | `get_badges(subject_user_id) -> list[TrustBadge]` |
| `reviews` | `review_rights`, `reviews`, `review_scores`, `review_responses`, `reputation_aggregates` | `create_review_rights(session, assignment_id)`; `get_reputation(user_id) -> Reputation` |
| `safety` | `blocks`, `reports`, `report_notes` | `is_blocked_between(a, b) -> bool`; `blocked_ids_for(user_id) -> set[UUID]` |
| `notifications` | `notifications`, `notification_preferences` | `enqueue(session, recipient_id, template, data)` (writes a job, never sends inline) |
| `privacy` | `consent_records`, `privacy_requests` | `has_consent(user_id, purpose) -> bool`; `record_consent(...)` |
| `audit` | `audit_logs` | `record(session, actor, action, target, reason, metadata)` |
| `analytics` | `product_events`, `daily_metrics`, `api_request_stats` | `track(session, event_name, actor_pseudonym, props)` |
| `media` | `media_objects` | `create_upload(owner, kind) -> PresignedUpload`; `finalize_upload(media_id)`; `presigned_get(media_id, viewer)`; `schedule_delete(media_id)` |
| `voice` | `voice_extractions` | `start_extraction(user_id, media_id, language) -> ExtractionId`; `get_extraction(user_id, extraction_id)` |
| `admin` | none (orchestrates other modules) | Not called by other modules |
| `jobsqueue` (infrastructure) | `background_jobs` | `enqueue(session, job_type, payload, run_at=None, dedupe_key=None)` |

### 9.6 Allowed dependency directions between modules

Arrows mean "may call the public interface of". Anything not shown is forbidden and checked by the import-linter contract in 25.3.

```mermaid
flowchart LR
    admin --> identity & workers & jobs & hiring & reviews & verification & safety & privacy & audit & analytics
    hiring --> jobs & workers & reviews & safety & notifications & audit & identity
    jobs --> catalog & media & notifications & audit & identity
    matching --> workers & jobs & catalog & safety & reviews & verification
    hiring --> matching
    workers --> catalog & media & privacy & identity
    voice --> media & workers & privacy
    reviews --> notifications & audit
    safety --> notifications & audit
    privacy --> audit
    verification --> audit & notifications
    notifications --> jobsqueue
    analytics --> jobsqueue
```

Rules that the diagram cannot show:

- `matching` is read-only: it never writes to tables owned by other modules (v0.1 §11.6).
- `notifications`, `audit` and `analytics` never call back into business modules.
- A module may read another module's data only through that module's `public.py`. The one exception is the **matching candidate SQL query** (15.9), which joins `worker_profiles`, `worker_trades`, `worker_availability` and `reputation_aggregates` in one statement for performance. It lives in `matching/persistence/candidate_query.py`, is read-only, and is covered by a dedicated test so schema changes in `workers` break it loudly.

---

## 10. Container and Deployment Unit Architecture

### 10.1 Container diagram

```mermaid
flowchart LR
    Browser[Worker / employer / admin browser]
    Edge[TLS edge and reverse proxy]
    Next[Next.js web application]
    API[Stateless FastAPI API instances]
    Worker[Background worker instances]
    Scheduler[Singleton scheduler / scheduled platform job]
    DB[(PostgreSQL + PostGIS primary)]
    Objects[(Media object storage)]
    OTP[OTP provider]
    Voice[Voice/extraction provider]
    Obs[Logs, metrics, alerts]

    Browser -->|HTTPS| Edge
    Edge --> Next
    Edge -->|Same-origin /api route| API
    API --> DB
    Worker --> DB
    Scheduler --> DB
    API --> Objects
    Worker --> Objects
    API --> OTP
    Worker --> Voice
    API --> Obs
    Worker --> Obs
    Next --> Obs
```

### 10.2 Deployment units

| Unit | Runtime responsibility | Scaling unit | State |
|---|---|---|---|
| Next.js web | Public rendering, web assets, role-aware UI | Web instance | Stateless application; browser holds approved session state |
| FastAPI API | REST commands/queries, transactions, authorization | API instance | Stateless except external/database connections |
| Background worker | Voice, media, notifications, outbox consumption, aggregates | Worker instance or partition | Idempotent processing with persisted job state |
| Scheduler | Availability/job/offer expiry and cleanup triggers | One effective leader | Uses platform scheduler or database advisory locking |
| PostgreSQL/PostGIS | Authoritative data, jobs/outbox, geographic retrieval | Primary with managed recovery | Stateful |
| Media storage | Binary media | Provider-managed | Stateful external content |

### 10.3 Same-origin web/API routing

Prefer one public origin where practical:

- Web routes are served by Next.js.
- `/api/*` is routed by the edge/reverse proxy to FastAPI.
- The browser does not need broad cross-origin credentials.
- Secure refresh cookies can be scoped deliberately.
- CORS remains deny-by-default for unapproved origins.

This is a deployment routing choice, not a backend-for-frontend service. FastAPI remains the owner of business APIs.

### 10.4 Backend statelessness

API instances must not rely on local memory for:

- Login sessions.
- OTP attempts.
- Application or assignment state.
- Idempotency records.
- Background-job state.
- Rate limits that must hold across instances.
- Match configuration that differs between instances.

Local caches are allowed only when their loss is harmless and expiry is acceptable.

### 10.5 Database-backed MVP asynchronous infrastructure

For modest MVP volume, persisted PostgreSQL job/outbox tables are sufficient:

- No additional broker is required on day one.
- Workers claim jobs using safe locking semantics.
- Attempts, next-retry time, and terminal failure are persisted.
- Scheduled cleanup and expiry use recurring triggers and idempotent handlers.
- A dedicated broker can replace the transport later without changing domain events.

This is a deliberate trade-off: simpler operations in exchange for careful polling/index management and a lower practical throughput ceiling than specialized infrastructure.

### 10.6 MVP runtime topology (Docker Compose)

The demonstration and local development deployment runs on one host. Each box is one Compose service.

```mermaid
flowchart TB
    subgraph host[Single host: laptop or one VM]
        caddy[caddy<br/>ports 80, 443]
        web[web<br/>Next.js, port 3000]
        api[api<br/>Uvicorn + FastAPI, port 8000]
        worker[worker<br/>python -m app.worker]
        migrate[migrate<br/>alembic upgrade head, runs once]
        db[(db<br/>postgis/postgis:16-3.4)]
        minio[(minio<br/>S3 API 9000, console 9001)]
        vol1[(volume: pgdata)]
        vol2[(volume: miniodata)]
        vol3[(volume: whisper-models)]
    end
    caddy --> web
    caddy -->|/api/*| api
    api --> db
    worker --> db
    migrate --> db
    api --> minio
    worker --> minio
    db --- vol1
    minio --- vol2
    worker --- vol3
```

| Service | Image / build | Command | Depends on | Restart policy |
|---|---|---|---|---|
| `db` | `postgis/postgis:16-3.4` | default | none | `unless-stopped` |
| `migrate` | `apps/api/Dockerfile` | `alembic upgrade head` | `db` healthy | `no` (one-shot) |
| `api` | `apps/api/Dockerfile` | `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2 --proxy-headers --forwarded-allow-ips=*` (trusts any forwarder; set it to Caddy's address in staging/prod) | `migrate` completed | `unless-stopped` |
| `worker` | `apps/api/Dockerfile` (same image) | `python -m app.worker` | `migrate` completed | `unless-stopped` |
| `web` | `apps/web/Dockerfile` | `node server.js` (Next.js standalone output) | `api` | `unless-stopped` |
| `minio` | `minio/minio` | `server /data --console-address :9001` | none | `unless-stopped` |
| `minio-init` | `minio/mc` | creates bucket `workly-media`, sets it private | `minio` | `no` |
| `caddy` | `caddy:2` | default with `infra/Caddyfile` | `web`, `api` | `unless-stopped` |

The full file is in 23.8.

### 10.7 Process model inside each unit

**API (`api`)**

- Uvicorn with 2 worker processes on the demo host (scale with `--workers` = CPU cores, then by adding containers).
- Each process holds one SQLAlchemy async engine with `pool_size=5, max_overflow=5`. Two processes × 10 = at most 20 connections, below PostgreSQL's default 100 (see 21.9).
- No in-process state beyond read-only caches of the trade/locality catalogue (refreshed every 5 minutes; harmless if stale).

**Worker (`worker`)**

- One Python process running an asyncio event loop with these concurrent tasks:
  1. `job_consumer("default", concurrency=4)`: notifications, projections, expiry handlers, media processing.
  2. `job_consumer("voice", concurrency=1)`: transcription is CPU heavy; one at a time on a laptop.
  3. `scheduler_loop()`: runs only while it holds PostgreSQL advisory lock `hashtext('workly.scheduler')`; enqueues the periodic jobs from 17.9.
- Graceful shutdown on `SIGTERM`: stop claiming, wait up to 30 s for in-flight jobs, release leases by setting `locked_until = now()` on unfinished rows.

**Scheduler**

- Not a separate container in the MVP. If two worker containers run, only the one holding the advisory lock schedules; the other only consumes jobs. If the leader dies, its session ends, the lock is released, and another worker takes over within one loop interval (15 s).

### 10.8 Job-queue mechanics in detail

The v0.1 outbox (§10.5, §17.2) is implemented with one table. A business transaction inserts the job row in the same transaction as the business change, so commit and enqueue are atomic.

```sql
-- Claim up to :batch jobs for a queue; safe with many concurrent workers.
UPDATE background_jobs
SET    status       = 'RUNNING',
       attempts     = attempts + 1,
       locked_by    = :worker_id,
       locked_until = now() + make_interval(secs => :lease_seconds),
       started_at   = now()
WHERE  id IN (
    SELECT id
    FROM   background_jobs
    WHERE  queue = :queue
      AND  status IN ('PENDING', 'RETRY')
      AND  run_at <= now()
    ORDER  BY priority DESC, run_at
    LIMIT  :batch
    FOR UPDATE SKIP LOCKED
)
RETURNING id, job_type, payload, attempts, correlation_id;
```

- **Lease recovery:** a scheduled sweep (`jobs.reclaim_expired_leases`, every minute) sets `status='RETRY'` for rows with `status='RUNNING' AND locked_until < now()`. This covers a worker crash.
- **Success:** `status='SUCCEEDED', finished_at=now()`.
- **Retryable failure:** `status='RETRY', run_at = now() + backoff(attempts), last_error_code=:code`.
- **Terminal failure** (attempts ≥ `max_attempts` or non-retryable error): `status='DEAD'`; surfaced on the admin System page (12.16) with a "Replay" button that resets it to `PENDING` (audited).
- **Backoff:** `min(2^attempts × 5 s, 15 min) ± 20% jitter`.
- **Deduplication:** optional `dedupe_key` with a partial unique index on `(job_type, dedupe_key) WHERE status IN ('PENDING','RETRY','RUNNING')`, so enqueuing "expire availability for worker X" twice does nothing.
- **Polling:** each consumer polls every 1 s when the last poll found work, backing off to 5 s when idle. At MVP volume this is negligible load. `LISTEN/NOTIFY` can wake consumers instantly later without changing the table.
- **Cleanup:** `SUCCEEDED` rows older than 7 days and `DEAD` rows older than 30 days are deleted by `jobs.purge_finished` (daily).

---

## 11. Backend Component Architecture

### 11.1 Internal component structure

Each backend module follows a consistent internal pattern:

```text
module/
  api/             HTTP routes and request/response contracts
  application/     Use cases, orchestration, transaction boundaries
  domain/          Entities, value objects, rules, state machines
  persistence/     Repositories and queries
  integrations/    Provider adapters where the module needs them
  jobs/            Idempotent background handlers
  tests/           Unit, integration, authorization, and contract tests
```

Not every small module needs every physical directory, but the dependency direction remains:

`API → Application → Domain`

and infrastructure implementations satisfy application/domain interfaces.

### 11.2 Identity and access component

**Responsibilities:**

- OTP challenge lifecycle.
- Session establishment, refresh rotation, and revocation.
- JWT access-token verification.
- User account status and role/capability resolution.
- Authorization policy primitives.
- Recent-authentication checks for sensitive actions.

**Important rules:**

- Plaintext OTPs never enter logs or persistent records.
- JWT validity does not override an account suspended after token issuance; sensitive paths check current account/session state.
- Admin grants are not encoded indefinitely in long-lived tokens without revocation handling.
- Authorization considers object ownership and resource state, not only a role claim.

### 11.3 Worker profile and availability components

**Profile responsibilities:**

- Draft and published profile representations.
- Trade-specific experience and compensation.
- Publication completeness.
- Portfolio references and moderation state.
- Public/private field projection.

**Availability responsibilities:**

- Available-now state with expiry.
- Future date ranges and schedules.
- Time-zone-aware interpretation.
- Expiry events and matching projection.

**Boundary:** profile display may include reputation and verification, but those values come from their owning modules rather than editable worker fields.

### 11.4 Jobs component

**Responsibilities:**

- Demand-type-specific validation.
- Drafts and publication.
- Positions and openings.
- Immutable published revisions.
- Expiry, close, repost, and suspension.
- Protected location handling.

**Important rule:** after responses or assignments exist, material edits create a revision. Accepted assignments retain the revision accepted by both parties.

### 11.5 Hiring component

**Responsibilities:**

- Applications and offers.
- Shortlist, rejection, selection, and confirmation.
- Atomic opening consumption.
- Assignment state transitions.
- Cancellation, completion, and participant history.
- Contact-reveal authorization with privacy policies.

**Concurrency invariant:** for each position, `filled_count <= openings` at all times.

### 11.6 Matching component

**Responsibilities:**

- Build safe candidate-retrieval criteria.
- Execute geographic and eligibility queries.
- Score normalized components.
- Produce ranked results and explanations.
- Persist minimal match telemetry and weight version.

Matching has no permission to create assignments or change worker availability.

### 11.7 Trust components

**Verification:**

- Separate signal types and states.
- Mandatory mock flag and display semantics.
- Reviewer, expiry, and revocation metadata.

**Reviews:**

- Derive rights from completed assignments.
- Enforce one review per participant.
- Blind-publication rules.
- Structured dimensions and moderation.
- Confidence-adjusted reputation projections.

**Safety:**

- Blocks and reports.
- Restricted moderator access.
- Reasoned decisions and participant-safe outcomes.

### 11.8 Privacy, admin, and audit components

**Privacy:**

- Purpose/version consent records.
- Visibility rules.
- Deletion/access/correction request state.
- Retention cleanup coordination.

**Admin:**

- Permission-specific queries and commands.
- Reason-required actions.
- No direct arbitrary SQL editing as a product feature.
- Aggregated metrics separated from sensitive case management.

**Audit:**

- Append-oriented records.
- Actor, action, target, reason, safe metadata, correlation ID.
- No ordinary update/delete endpoint.

### 11.9 Cross-cutting components

- Configuration validation.
- Database session and transaction management.
- Error mapping and correlation IDs.
- Rate limiting and idempotency.
- Structured logging and metrics.
- Clock and identifier abstractions for deterministic tests.
- Localization/catalogue access.
- Pagination and filtering primitives.

Shared infrastructure must not absorb business rules merely because several modules use them.

### 11.10 Repository layout

One Git repository (monorepo) keeps the API contract, the frontend and the infrastructure in step.

```text
workly/
├── README.md                     Quick start, architecture link, team, demo script
├── docker-compose.yml            Local/demo stack (23.8)
├── .env.example                  Every variable from 23.10 with safe local defaults
├── infra/
│   ├── Caddyfile                 Same-origin routing (23.9)
│   └── scripts/
│       ├── demo_reset.sh         Drops and reseeds the demo database (22.8)
│       ├── backup.sh             pg_dump + MinIO mirror (22.10)
│       └── restore.sh
├── docs/
│   ├── architecture/             This document + diagrams
│   ├── adr/                      One file per ADR (ADR-001 … ADR-0xx)
│   ├── runbooks/                 24.8 runbooks, restore log
│   └── api/                      Exported openapi.json + Postman collection
├── apps/
│   ├── api/                      FastAPI backend (11.11)
│   └── web/                      Next.js frontend (12.7)
├── load/                         k6 scripts (search.js, select_final_opening.js)
└── .github/workflows/ci.yml      CI pipeline (23.11)
```

### 11.11 Backend package layout

```text
apps/api/
├── pyproject.toml                Dependencies, ruff, mypy, pytest config
├── Dockerfile
├── alembic.ini
├── migrations/                   Alembic env + versions/ (one file per change)
├── seeds/
│   ├── catalog.py                Trades, skills, localities (Gurugram, Rohtak)
│   └── demo.py                   28+ demo workers, demand users, admins, jobs
└── app/
    ├── main.py                   create_app(): middleware, routers, exception handlers
    ├── worker.py                 Background worker entry point (10.7)
    ├── core/                     Cross-cutting only (v0.1 §11.9)
    │   ├── config.py             Settings (pydantic-settings), validated at startup
    │   ├── db.py                 Async engine, session factory, UnitOfWork
    │   ├── errors.py             AppError hierarchy + error-envelope handlers
    │   ├── security.py           JWT encode/decode, hashing helpers
    │   ├── middleware.py         Correlation ID, request logging, body-size limit
    │   ├── ratelimit.py          Postgres-backed limiter (19.11)
    │   ├── idempotency.py        Idempotency-Key handling (v0.1 §14.5)
    │   ├── pagination.py         Cursor encode/decode (16.6, 15.14)
    │   ├── clock.py              Injectable clock for deterministic tests
    │   ├── ids.py                UUIDv7 generator
    │   ├── logging.py            structlog config + redaction processor
    │   └── i18n.py               Message catalogue lookup for notifications
    ├── infrastructure/
    │   ├── jobsqueue/            background_jobs model, enqueue(), consumer, scheduler
    │   ├── storage/              MediaStore protocol + MinioMediaStore + LocalFsMediaStore
    │   ├── otp/                  OtpSender protocol + MockOtpSender (+ Msg91OtpSender later)
    │   └── voice/                Transcriber + VoiceExtractor protocols and implementations
    └── modules/
        ├── identity/  workers/  demand/  catalog/  jobs/  hiring/  matching/
        ├── verification/  reviews/  safety/  notifications/  privacy/
        ├── audit/  analytics/  media/  voice/  admin/
        └── <module>/             Each module contains:
            ├── __init__.py
            ├── public.py         The only import surface for other modules (9.5)
            ├── router.py         FastAPI APIRouter; thin handlers
            ├── schemas.py        Pydantic request/response models and projections
            ├── service.py        Application use cases; owns transactions
            ├── domain.py         Enums, state-transition tables, pure rules
            ├── models.py         SQLAlchemy ORM models for tables this module owns
            ├── repository.py     Queries; no business decisions
            ├── handlers.py       Background-job handlers for this module
            └── tests/            test_domain.py, test_service.py, test_api.py, test_authz.py
```

Small modules (`demand`, `catalog`) can omit files they do not need, but must keep `public.py`.

### 11.12 Request pipeline (middleware and dependency order)

The v0.1 request lifecycle (spec §12.4) is implemented in this order. Order matters: correlation ID must exist before anything logs, and the body-size limit must run before parsing.

| Order | Component | Implementation | Failure response |
|---|---|---|---|
| 1 | Body-size limit | ASGI middleware: 1 MB for JSON, 6 MB for `multipart` on upload routes | `413 PAYLOAD_TOO_LARGE` |
| 2 | Correlation ID | Middleware: accept a valid incoming `X-Correlation-ID` (ULID/UUID format) from Caddy or generate one; bind to `structlog.contextvars`; echo in response header | n/a |
| 3 | Security headers (API) | Middleware: `Cache-Control: no-store` on authenticated responses, `X-Content-Type-Options: nosniff` | n/a |
| 4 | Request logging + stats | Middleware: logs method, route template (not raw path), status, latency; increments `api_request_stats` bucket | n/a |
| 5 | Exception mapping | `app.exception_handler(AppError)` and a catch-all for `Exception` → error envelope (16.8) | Per error |
| 6 | Rate limit | Route dependency `Depends(rate_limit("otp_request"))` (19.11) | `429 RATE_LIMITED` + `Retry-After` |
| 7 | Authentication | Dependency `Depends(current_principal)`: verifies JWT signature, `exp`, `sid` not revoked (for sensitive routes, see 19.10) | `401 AUTH_REQUIRED` / `AUTH_EXPIRED` |
| 8 | Coarse authorization | Dependency `Depends(require_capability("demand"))` or `require_permission("reviews.moderate")` | `403 FORBIDDEN` |
| 9 | Schema validation | Pydantic model with `model_config = ConfigDict(extra="forbid")` | `400 MALFORMED_REQUEST` (shape) / `422 VALIDATION_FAILED` (semantics) |
| 10 | Idempotency | Dependency `Depends(idempotent("applications.create"))` on retry-sensitive routes | Replays stored response, or `409 IDEMPOTENCY_KEY_REUSED` |
| 11 | Use case | `await service.apply_to_position(...)`: domain authorization, state checks, transaction, job enqueue | Domain `AppError`s |
| 12 | Response projection | `response_model=` projection; FastAPI serialises only declared fields | n/a |

### 11.13 Documentation and commenting standard

The project brief asks for "proper documentation and comments". These rules make that concrete and checkable in review.

**Backend (Python)**

- Every module package has a module docstring in `__init__.py` stating its responsibility and owned tables (copy from 9.5).
- Every public function in `service.py` and `public.py` has a Google-style docstring with: one-line summary, the requirement IDs it implements, `Args`, `Returns`, `Raises` (listing each `AppError` code), and any side effects (jobs enqueued, audit written).
- Every domain enum value has a one-line comment explaining when the state is entered.
- Inline comments explain *why* a rule exists or why a less obvious approach was chosen. Do not restate the code.
- FastAPI routes set `summary=`, `description=`, `tags=[module]`, and `responses={409: {...}}` so the generated OpenAPI is self-documenting. Request schemas include `json_schema_extra={"examples": [...]}`.
- `ruff` enforces docstrings on public functions (`D` rules, Google convention); `mypy --strict` on `modules/*/domain.py` and `core/`.

**Frontend (TypeScript)**

- TSDoc on exported components, hooks and API functions: purpose, props, and which endpoint/requirement they serve.
- Components that implement a business rule in the UI (for example hiding an action until `allowed_actions` contains it) carry a comment pointing to the server rule, because the server is authoritative.

**Example: a fully documented use case**

```python
async def select_application(
    uow: UnitOfWork,
    principal: Principal,
    application_id: UUID,
    expected_version: int,
) -> AssignmentView:
    """Select an applicant and reserve one opening on the position.

    Implements HIRE-003, HIRE-006, HIRE-007. Creates an assignment in
    PENDING_CONFIRMATION; the worker must confirm before the deadline
    (ADR-019) or the opening is released by the expiry job.

    Args:
        uow: Unit of work; this function owns the transaction.
        principal: Authenticated caller. Must own the job.
        application_id: Application to select.
        expected_version: Client's last-seen application version
            (optimistic concurrency, v0.1 §14.4).

    Returns:
        The owner's view of the new assignment, including allowed_actions.

    Raises:
        NotFound(APPLICATION_NOT_FOUND): missing, or caller is not the job
            owner (404 rather than 403 to avoid revealing existence).
        Conflict(STALE_VERSION): application changed since the client read it.
        Conflict(INVALID_STATE): application is not SUBMITTED/SHORTLISTED.
        Conflict(POSITION_ALREADY_FILLED): no opening left (QAS-02).
        Forbidden(USER_BLOCKED): a block exists between the parties.

    Side effects:
        Enqueues `notifications.send` for the worker; writes an
        assignment_events row; tracks `candidate_selected`.
    """
    async with uow:
        app = await uow.applications.get_for_update(application_id)
        if app is None:
            raise NotFound("APPLICATION_NOT_FOUND")
        job = await jobs_public.get_job_summary(uow.session, app.job_id)
        if job.owner_id != principal.user_id:
            # Same code as "missing" so non-owners cannot probe IDs (QAS-04).
            raise NotFound("APPLICATION_NOT_FOUND")
        if app.version != expected_version:
            raise Conflict("STALE_VERSION")
        if await safety_public.is_blocked_between(job.owner_id, app.worker_user_id):
            raise Forbidden("USER_BLOCKED")

        # Domain transition table rejects e.g. WITHDRAWN -> SELECTED (13.9).
        app.transition_to(ApplicationStatus.SELECTED, actor=principal.user_id)

        # Atomic predicate update: succeeds only if an opening remains.
        # This, not a read-then-write check, is what prevents overfilling.
        if not await jobs_public.reserve_opening(uow.session, app.position_id):
            raise Conflict("POSITION_ALREADY_FILLED")

        assignment = Assignment.pending_from_application(
            app, revision_id=job.current_revision_id,
            confirm_by=clock.now() + settings.confirmation_window(job.demand_type),
        )
        uow.assignments.add(assignment)
        await notifications_public.enqueue(
            uow.session, app.worker_user_id, "assignment.selected",
            {"assignment_id": str(assignment.id)},
        )
        await uow.commit()
    return AssignmentView.for_owner(assignment)
```

**Project documentation set**

| Document | Location | Updated when |
|---|---|---|
| README (quick start, demo script) | `/README.md` | Setup or demo steps change |
| This SAD | `docs/architecture/` | Any architectural behaviour changes |
| ADRs | `docs/adr/ADR-0xx-title.md` | A significant decision is made or reversed |
| API reference | Generated at `/api/v1/docs` (Swagger UI) and exported to `docs/api/openapi.json` in CI | Every API change (automatic) |
| Postman collection | `docs/api/workly.postman_collection.json` (generated from OpenAPI) | Each release |
| Module READMEs | `apps/api/app/modules/<m>/README.md` | Module rules or state machine change |
| Runbooks | `docs/runbooks/` | Operational procedure changes |
| CHANGELOG | `/CHANGELOG.md` | Each tagged release |

### 11.14 Configuration object

All runtime configuration is a single `Settings` class loaded from environment variables at startup. Invalid or missing required values stop the process before it serves traffic (v0.1 §23.6). Production-safety checks run in a validator:

```python
class Settings(BaseSettings):
    """Typed runtime configuration. See SAD 23.10 for every variable."""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["local", "ci", "staging", "production"]
    database_url: PostgresDsn
    jwt_signing_key: SecretStr
    otp_provider: Literal["mock", "msg91", "twilio"] = "mock"
    otp_mock_echo: bool = False          # Return code in API response (local only)
    voice_extractor: Literal["rules", "llm", "failing"] = "rules"
    # ... remaining fields from 23.10

    @model_validator(mode="after")
    def forbid_unsafe_production(self) -> "Settings":
        # AUTH-009: no test OTP shortcuts outside local/ci/staging demo.
        if self.env == "production" and (self.otp_provider == "mock" or self.otp_mock_echo):
            raise ValueError("Mock OTP is forbidden in production")
        return self
```

### 11.15 Error classes

```python
class AppError(Exception):
    """Base for expected, client-visible errors. Mapped to the error envelope."""
    status: int = 400
    def __init__(self, code: str, message: str | None = None, fields: dict | None = None): ...

class MalformedRequest(AppError): status = 400
class AuthRequired(AppError):      status = 401
class Forbidden(AppError):         status = 403
class NotFound(AppError):          status = 404
class Conflict(AppError):          status = 409
class ValidationFailed(AppError):  status = 422
class RateLimited(AppError):       status = 429
class DependencyUnavailable(AppError): status = 503
```

Unexpected exceptions become `500 INTERNAL_ERROR` with only the correlation ID; the stack trace goes to logs, never to the client. The full code list is in 16.8.

---

## 12. Frontend and Admin Architecture

### 12.1 Frontend responsibilities

The Next.js application owns:

- Navigation and role-aware experience composition.
- Public-page rendering and static assets.
- Form state, client guidance, and optimistic UI only where safe.
- API data fetching and cache invalidation.
- Language and accessible interaction.
- Upload and voice progress states.
- Display of server-derived permissions and workflow actions.

The frontend does **not** own:

- Final authorization.
- Review eligibility.
- Assignment transitions.
- Match-score calculation.
- Position fill counts.
- Verification status assignment.
- Admin permission decisions.

### 12.2 Frontend layers

| Layer | Responsibility |
|---|---|
| Routes/pages | Compose screens and route-level loading/error behavior |
| Feature components | Worker profile, jobs, candidates, assignments, reviews, admin cases |
| Design system | Accessible common controls and status/trust presentation |
| API client | Typed contracts, correlation/error handling, retry rules |
| Session boundary | Access-session state and safe refresh behavior |
| Form/draft state | Editable values and validation feedback |
| Server-state cache | API queries, invalidation, pagination |
| Analytics adapter | Approved events only, with sensitive-field exclusion |

### 12.3 Server-driven workflow actions

Assignment and job responses should include allowed actions or enough authoritative state for the frontend to derive them consistently.

Example conceptual response:

```json
{
  "assignment_id": "9df3...",
  "status": "CONFIRMED",
  "version": 4,
  "allowed_actions": ["START", "CANCEL", "VIEW_CONTACT"],
  "terms_revision_id": "revision-2"
}
```

The server still revalidates every action. `allowed_actions` improves UX but is not an authorization boundary.

### 12.4 Admin frontend separation

- Admin routes are protected by server-authorized APIs.
- The admin navigation is not included in ordinary marketplace bundles unless needed.
- Sensitive case details load only on explicit authorized request.
- Destructive actions require reason input and confirmation.
- Analyst dashboards use aggregate endpoints, not generalized raw-record endpoints.
- Technical health is separate from moderation permissions.

### 12.5 Browser persistence rules

- Avoid long-lived bearer tokens in local storage.
- Do not persist exact location, contact details, voice audio, or private report content in general-purpose browser caches.
- Clear sensitive server-state caches on sign-out and role/session change.
- Avoid service-worker caching of private API responses unless an explicit policy allows it.
- Ensure demo/test credentials cannot persist into production configuration.

### 12.6 Frontend technology choices

| Concern | Choice | Why this and not something heavier |
|---|---|---|
| Framework | Next.js App Router, TypeScript `strict` | Report baseline; file-based routes match the spec's route map |
| Rendering | Server Components for public pages; Client Components for authenticated marketplace and admin screens | Authenticated data uses the in-memory access token, so it is fetched client-side; public pages render on the server for speed and SEO |
| Styling | Tailwind CSS with design tokens in `tailwind.config.ts` | Mobile-first utilities, no runtime CSS-in-JS cost |
| Component primitives | Radix UI primitives (Dialog, Popover, Tabs, Toast) styled with Tailwind | Accessible focus management and ARIA without building it by hand |
| Animation | Motion (`motion/react`) | Declarative enter/exit, layout and gesture animation; respects reduced motion |
| Server state | TanStack Query | Caching, invalidation, retries with rules (12.11) |
| Forms | React Hook Form + Zod (schemas shared with the API types where possible) | Fast, accessible error handling |
| API types | `openapi-typescript` generates `src/lib/api/schema.d.ts` from the backend OpenAPI in CI | Frontend and backend contracts cannot drift silently |
| Mock API | MSW (Mock Service Worker) handlers in `src/mocks/` | Lets the frontend progress before an endpoint exists |
| i18n | `next-intl`, catalogues `messages/en.json`, `messages/hi.json` | Locale switch without losing form state |
| Maps | Leaflet + react-leaflet, OSM tiles, loaded with `next/dynamic` (`ssr: false`) | Leaflet needs `window`; dynamic import keeps it out of the first bundle |
| Icons | `lucide-react` | Tree-shakable SVG icons |
| Voice capture | Browser `MediaRecorder` API (`audio/webm;codecs=opus`, fallback `audio/mp4` on Safari) | No library needed |

### 12.7 Frontend folder structure

```text
apps/web/
├── next.config.ts                output: "standalone"; security headers (19.13)
├── tailwind.config.ts            Tokens: colors, radii, spacing, breakpoints
├── messages/                     en.json, hi.json
└── src/
    ├── app/
    │   ├── [locale]/
    │   │   ├── (public)/         /, /sign-in, /register, /verify-otp, /policies/[policy]
    │   │   ├── (marketplace)/    Shared authenticated shell (bottom nav / sidebar)
    │   │   │   ├── worker/       onboarding, dashboard, profile, portfolio, jobs, applications, assignments, reviews
    │   │   │   ├── hire/         dashboard, workers, jobs, jobs/new, jobs/[jobId], candidates, assignments
    │   │   │   ├── notifications/  reports/  settings/
    │   │   └── admin/            Separate shell; code-split from marketplace
    │   └── layout.tsx            <html lang>, fonts, providers
    ├── components/
    │   ├── ui/                   Button, Input, Select, Dialog, Sheet, Toast, Skeleton, Badge, Tabs, EmptyState
    │   ├── motion/               FadeIn, StaggerList, PageTransition, AnimatedNumber, Pulse (12.10)
    │   ├── domain/               WorkerCard, JobCard, PositionCard, AssignmentCard, TrustBadge,
    │   │                         MatchReasons, ScoreBar, RatingInput, StatusTimeline, CompensationInput,
    │   │                         TradeSelect, LocalitySelect, AvailabilityToggle
    │   └── layout/               AppShell, BottomNav, SideNav, TopBar, RoleSwitcher, LanguageSwitcher
    ├── features/                 One folder per feature: auth, onboarding, voice, worker-search,
    │                             job-post, candidates, assignments, reviews, reports, admin-*
    │   └── <feature>/            components/, hooks/ (useXQuery, useXMutation), schema.ts, index.ts
    ├── lib/
    │   ├── api/                  client.ts (fetch wrapper), schema.d.ts (generated), errors.ts
    │   ├── auth/                 session store, refresh logic, <RequireCapability>
    │   ├── format/               money (₹ from paise), distance, dates (Asia/Kolkata display)
    │   └── analytics.ts          Approved events only (v0.1 §12.2)
    └── mocks/                    MSW handlers + fixtures
```

### 12.8 Route map with rendering and access rules

| Route (prefixed by `/[locale]`) | Rendering | Access guard | Primary API calls |
|---|---|---|---|
| `/` | Server, static | Public | none (static marketing copy) |
| `/sign-in`, `/register` | Client | Public; redirect if signed in | `POST /auth/otp/request` |
| `/verify-otp` | Client | Public with pending challenge | `POST /auth/otp/verify` |
| `/policies/[policy]` | Server, static | Public | none |
| `/worker/onboarding` | Client | `worker` capability | `PUT /worker/profile`, `POST /worker/voice-extractions`, `GET /catalog/*` |
| `/worker/dashboard` | Client | `worker` | `GET /worker/profile`, `GET /assignments?role=worker`, `GET /offers?status=SENT` |
| `/worker/profile`, `/preview` | Client | `worker` | `GET/PATCH /worker/profile`, `GET /worker/profile/preview` |
| `/worker/portfolio` | Client | `worker` | `GET/POST/DELETE /worker/portfolio`, `POST /media/uploads` |
| `/worker/jobs`, `/worker/jobs/[jobId]` | Client | `worker` | `GET /jobs`, `GET /jobs/{id}`, `POST /positions/{id}/applications` |
| `/worker/applications` | Client | `worker` | `GET /applications?mine=true`, `GET /offers` |
| `/worker/assignments`, `/worker/reviews` | Client | `worker` | `GET /assignments`, `GET/PUT /assignments/{id}/review` |
| `/hire/dashboard` | Client | `demand` | `GET /jobs?owner=me`, `GET /assignments?role=demand` |
| `/hire/workers`, `/hire/workers/[workerId]` | Client | `demand` | `GET /workers/search`, `GET /workers/{id}`, `POST /positions/{id}/offers` |
| `/hire/jobs`, `/new`, `/[jobId]` | Client | `demand` | `POST/PATCH /jobs`, `POST /jobs/{id}/publish` |
| `/hire/jobs/[jobId]/candidates` | Client | `demand` + owner (server-checked) | `GET /jobs/{id}/applications`, select/shortlist/reject |
| `/hire/jobs/[jobId]/dispatch` | Client | `demand` + owner | `GET /jobs/{id}/dispatch` (Instant radar, 12.10) |
| `/hire/assignments` | Client | `demand` | `GET /assignments` |
| `/notifications`, `/reports`, `/settings/*` | Client | Any signed-in user | As in spec §11.2 |
| `/admin/**` | Client, separate bundle | Any admin permission; each page checks its own permission | `/admin/*` endpoints |

Guards in the frontend only decide what to render. The API enforces every rule again (v0.1 §12.1).

### 12.9 Responsive layout specification

Mobile first. Tailwind default breakpoints.

| Breakpoint | Width | Navigation | Layout rules |
|---|---|---|---|
| base | < 640 px | Bottom tab bar (4–5 items) + top bar with role switcher | Single column; sticky primary action button above the tab bar; filters open in a bottom sheet; map toggles with list (not side by side) |
| `sm` | ≥ 640 px | Bottom tab bar | Cards in 1 column with more padding; dialogs become centred modals |
| `md` | ≥ 768 px | Collapsible side rail (icons) | 2-column card grids; filters in a slide-over panel |
| `lg` | ≥ 1024 px | Full sidebar with labels | Search: filters left (280 px), results centre, map right (sticky); admin tables replace card lists |
| `xl` | ≥ 1280 px | Full sidebar | Content max width 1200 px, centred |

Additional rules:

- Touch targets at least 44 × 44 px (spec §11.4). Primary buttons are full width on base.
- Use `dvh` units for full-height sheets so mobile browser toolbars do not hide actions.
- Respect `env(safe-area-inset-bottom)` under the bottom tab bar.
- Admin tables (`lg`+) degrade to stacked cards below `lg` (spec §11.3).
- Images use `next/image` with `sizes` set per breakpoint; portfolio thumbnails are requested at 320 px and 640 px widths.
- Test viewports in Playwright: 360 × 800 (low-end Android), 390 × 844 (iPhone), 768 × 1024 (tablet), 1440 × 900 (laptop).

### 12.10 Motion and animation system

Animation should make state changes understandable (something appeared, moved, was confirmed). It must never delay a user from acting and must switch off for users who ask for reduced motion.

**Tokens** (in `src/components/motion/tokens.ts`):

| Token | Value | Use |
|---|---|---|
| `duration.fast` | 150 ms | Hover, press, toggles |
| `duration.base` | 220 ms | Enter/exit of cards, dialogs, toasts |
| `duration.slow` | 350 ms | Page transitions, score bars |
| `ease.standard` | `[0.2, 0, 0, 1]` | Most transitions |
| `ease.emphasized` | `[0.3, 0, 0, 1]` | Confirmations, success states |
| `spring.gentle` | `{ type: "spring", stiffness: 300, damping: 30 }` | Layout shifts, reordering |
| `stagger` | 40 ms per item, max 8 items animated | List entrances |

**Catalogue of animations:**

| Where | What animates | Spec | Reduced-motion fallback |
|---|---|---|---|
| Route change (marketplace shell) | Content fades and rises 8 px | `duration.slow`, `ease.standard`, via `AnimatePresence` in the segment layout | Instant swap |
| Search results / job feed | Cards stagger in | opacity 0→1, y 12→0, `stagger` | Fade only |
| Re-sorting results after a filter change | Cards move to new positions | `layout` prop with `spring.gentle` | No movement |
| Match score bar | Each of 6 component segments grows from 0 to its value | Width animation `duration.slow`, sequential 60 ms offsets | Static bar |
| Match score number | Counts up from 0 | `AnimatedNumber`, 400 ms | Static number |
| Instant dispatch "radar" | Concentric pulse rings around the job pin while round is active; worker dots appear as offers are sent; dot turns green on accept | CSS keyframes, 2 s loop; stops when assignment confirmed | Static rings + text status ("Waiting for 5 workers…") |
| Available-now toggle | Knob slides; green glow pulse once | `duration.fast` | No pulse |
| Voice recorder | Live level meter bars from `AnalyserNode`; recording dot pulses | 60 fps via `requestAnimationFrame`, transform only | Numeric "Recording 0:12" |
| Voice extraction review | Extracted fields fill in one by one with a highlight | `stagger` 80 ms, highlight fades over 1.2 s | Fields appear at once, highlighted |
| Bottom sheet / dialog | Slide up (mobile), scale 0.96→1 + fade (desktop) | `duration.base`; drag-to-dismiss on mobile sheets | Fade only |
| Toasts | Slide in from top on mobile, bottom-right on desktop | `duration.base` | Fade |
| Assignment status timeline | New step's connector line draws, dot pops | `duration.slow`, `ease.emphasized` | Static |
| Confirmed hire / review submitted | Check-mark path draws inside a circle | SVG `pathLength` 0→1, 450 ms | Static check |
| Skeleton loaders | Shimmer gradient | 1.4 s linear loop | Static grey blocks |
| Trust badge tooltip | Popover fade + 4 px rise | `duration.fast` | Fade only |
| Landing page hero | Worker-card carousel and counters | Scroll-triggered `whileInView`, once | Static |

**Rules:**

- Animate only `transform` and `opacity` (plus `width` for score bars on small elements) to stay on the GPU compositor and avoid layout jank on low-end phones.
- Wrap the app in `<MotionConfig reducedMotion="user">` so Motion honours `prefers-reduced-motion`. CSS keyframes use `@media (prefers-reduced-motion: reduce)` overrides.
- No animation longer than 450 ms blocks input. Buttons are clickable during entrance animations.
- Never animate on every poll refresh. Only animate when an item is new or its state changed (compare IDs/versions).
- Error states do not shake or flash. They show a static message, because shaking is inaccessible and alarming.
- Motion is imported only in Client Components; public static pages use CSS transitions to keep their JavaScript small.

### 12.11 Session handling and data fetching

**Session store** (`lib/auth/session.ts`): holds `{ accessToken, expiresAt, user, capabilities }` in memory (a Zustand store or React context). Nothing is written to `localStorage` (v0.1 §12.5).

**Startup:** on app load, call `POST /api/v1/auth/refresh` once. The HttpOnly refresh cookie is sent automatically. Success gives an access token; `401` means signed out.

**API client** (`lib/api/client.ts`):

1. Adds `Authorization: Bearer <accessToken>`, `Accept-Language`, and for commands an `Idempotency-Key` (a UUID generated once per user action and reused on retry).
2. If the token expires within 60 s, refreshes first. Concurrent requests share one in-flight refresh promise (no refresh storms).
3. On `401 AUTH_EXPIRED`, refreshes once and retries the request once. A second `401` clears the session and redirects to `/sign-in?next=…`.
4. Parses the error envelope into an `ApiError { status, code, message, fields, correlationId }`.

**TanStack Query defaults:**

| Setting | Value | Reason |
|---|---|---|
| `staleTime` (catalogues) | 10 min | Rarely change |
| `staleTime` (search, feeds) | 30 s | Freshness matters for availability |
| `staleTime` (assignment detail) | 0, plus `refetchInterval: 15 s` while status is `PENDING_CONFIRMATION` or an Instant dispatch is active | Shows the other party's action without websockets |
| Query retries | 2 for `GET` on network error/503; 0 for 4xx | v0.1 §16.2 |
| Mutation retries | 0 automatic. On timeout, re-query the resource; on manual retry reuse the same `Idempotency-Key` | Avoid duplicate jobs/reviews (spec §11.5) |
| On sign-out | `queryClient.clear()` | v0.1 §12.5 |

**Error presentation:** field errors (`422`, `fields`) map onto form inputs; `409` shows "This changed while you were viewing it" with a Refresh button; `429` shows the wait time; `5xx` shows a message with the correlation ID for support.

### 12.12 Forms

- Each form has one Zod schema in `features/<f>/schema.ts`. Client validation mirrors server rules for fast feedback only; server `422` responses are the authority and are merged into the form.
- Error summary at the top of long forms (job post, onboarding) with links to each invalid field (spec §11.4).
- Multi-step forms (onboarding, job post) save a server draft at each step (`PUT /worker/profile`, `PATCH /jobs/{id}`), so a refresh or language change loses nothing. No sensitive draft data goes into `localStorage`.
- Compensation inputs accept rupees with up to 2 decimals and convert to paise before sending. The unit (per day/month/job) is always shown next to the amount (spec §11.7).

**Job-post wizard steps:** 1) demand type (three large cards with icons and one-line descriptions) → 2) basics (title, description, locality, photos) → 3) positions (repeatable position cards; Instant locks to one) → 4) schedule (Instant: arrival within 30/60/120 min; Project: start date + duration days; Employment: start date + employment type) → 5) benefits (food, accommodation, transport toggles) → 6) preview with a live "eligible workers nearby" count from `POST /matching/preview` → Publish.

### 12.13 Internationalisation

- Locale is the first URL segment (`/en/...`, `/hi/...`) and the user's `locale` preference on the server for notifications.
- All UI strings live in `messages/*.json`. Trade and skill names come localised from the catalogue API (`label_en`, `label_hi`).
- Numbers and currency use `Intl.NumberFormat('en-IN' | 'hi-IN', { style: 'currency', currency: 'INR' })` (₹1,20,000 grouping).
- Dates and times display in `Asia/Kolkata`; the API sends UTC ISO 8601.
- Fonts: a Latin + Devanagari pair (for example Inter + Noto Sans Devanagari) loaded through `next/font` with `display: swap`.
- Error codes from the API are translated on the client by code (`errors.POSITION_ALREADY_FILLED`), not by the server's English message.

### 12.14 Maps

- `WorkerMap` and `JobMap` components render OSM tiles with attribution, a circle for the search radius, and markers at **approximate** points. The API returns a rounded display point (≈ 500 m grid, see 20.4), never the exact base location.
- Markers cluster above 30 points (`react-leaflet-cluster`).
- The map is optional. Every map view has an equivalent list, and the map has `aria-hidden="true"` with the list as the accessible representation.
- Location input: "Use my location" (browser geolocation, optional) or a searchable locality picker backed by `GET /catalog/localities?q=`. Both produce a `locality_id` plus an optional precise point that is sent once and stored as the protected location (v0.1 §15.3).

### 12.15 Voice onboarding UI states

| State | What the user sees | Next action |
|---|---|---|
| `consent` | Short explanation of what is recorded, who processes it (local Whisper or named LLM provider), and how long audio is kept; checkbox | Agree → `idle` |
| `idle` | Large microphone button; example sentence in Hindi | Tap → `recording` |
| `recording` | Level meter, timer (max 90 s), Stop button | Stop → `uploading` |
| `uploading` | Progress bar (upload to presigned URL) | Done → `processing` |
| `processing` | "Understanding your details…" with skeleton fields; polls `GET /worker/voice-extractions/{id}` every 2 s, gives up after 90 s | `SUCCEEDED` → `review`; `FAILED` → `failed` |
| `review` | Each extracted field as an editable input marked "Suggested from your voice"; missing fields highlighted and asked as follow-up questions (report §4.5) | Confirm → saves draft; nothing is published |
| `failed` | "We couldn't understand the recording." Buttons: Try again / Fill the form instead. Fields already typed are kept (VOICE-009) | Either path |

### 12.16 Admin interface

| Page | Required permission (19.12) | Contents |
|---|---|---|
| `/admin` | any admin | Marketplace cards and technical cards (spec §16.1), each showing data freshness |
| `/admin/users` | `users.read` / `users.suspend` | Search by user ID or exact phone (phone search is audited); suspend/restore with reason |
| `/admin/jobs` | `jobs.moderate` | Reported/flagged jobs, revision history, suspend/restore |
| `/admin/verification` | `verification.review` | Mock verification queue; every row and button labelled "DEMO" |
| `/admin/reviews` | `reviews.moderate` | Reported reviews and responses; hide/restore/remove with reason |
| `/admin/reports` | `reports.read` / `reports.resolve` | Queue with filters (status, category, age); assign to self; notes; resolution |
| `/admin/analytics` | `analytics.read` | Funnel charts and KPI table (spec §3.4), CSV export of aggregates |
| `/admin/audit` | `audit.read` | Filter by actor, action, target, date |
| `/admin/system` | `system.read` | Request rate/error/latency from `api_request_stats`, job-queue depth and oldest age, DEAD jobs with Replay (`system.replay_jobs`), provider status |
| `/admin/roles` | `roles.manage` (super admin) | Grant/revoke admin roles; requires recent authentication |

Every destructive action opens a confirmation dialog with a required reason field (minimum 10 characters) and shows the participant impact first (spec §16.3).

---

## 13. Runtime Architecture and Critical Workflows

### 13.1 OTP sign-in

```mermaid
sequenceDiagram
    actor U as User
    participant W as Web
    participant A as Identity API
    participant P as OTP provider
    participant D as Database

    U->>W: Enter mobile number
    W->>A: Request OTP
    A->>A: Apply number/device/network limits
    A->>D: Store hashed challenge and expiry
    A->>P: Send OTP
    A-->>W: Challenge accepted
    U->>W: Enter OTP
    W->>A: Verify challenge
    A->>D: Atomically consume valid challenge
    A->>D: Create rotating refresh session
    A-->>W: Access session + secure refresh cookie
    W-->>U: Authenticated destination
```

**Failure behavior:** provider timeout does not reveal whether another account exists. Verification retries cannot reuse a consumed challenge. Existing sessions remain usable if the OTP provider later fails.

### 13.2 Publish a job

1. The demand user submits a complete draft.
2. Jobs API authenticates and checks demand capability/account status.
3. Domain validation applies common and demand-specific rules.
4. Locality references are resolved to protected geographic values.
5. A transaction writes the published revision, positions, job status, and outbox event.
6. The API returns the published job and version.
7. Matching/notification workers identify eligible workers asynchronously.
8. Analytics records an approved publication event.
9. Later edits follow revision rules rather than mutating accepted history.

### 13.3 Instant job and final-opening concurrency

```mermaid
sequenceDiagram
    actor C as Customer
    actor W as Worker
    participant API as Hiring API
    participant DB as PostgreSQL
    participant O as Outbox

    C->>API: Publish instant job
    API->>DB: Commit job, position, revision, event
    W->>API: Respond to position
    API->>DB: Create idempotent application/response
    C->>API: Select worker for final opening
    API->>DB: Begin transaction and lock position
    API->>DB: Recheck job, position, candidate, blocks, and current opening
    alt Opening remains
        API->>DB: Create pending assignment and update fill allocation
        API->>O: Commit selection events
        API-->>C: Selection successful
    else Opening already filled
        API-->>C: 409 POSITION_ALREADY_FILLED
    end
    W->>API: Confirm assignment terms
    API->>DB: Validate participant and transition assignment
    API->>O: Commit confirmation event
```

The exact allocation model may reserve an opening at selection or confirmation, but it must be consistent and time-bounded. The chosen policy must prevent both overfilling and indefinite reservation by abandoned pending assignments.

### 13.4 Voice-assisted profile creation

```mermaid
sequenceDiagram
    actor W as Worker
    participant Web as Web app
    participant API as Profile API
    participant DB as Database
    participant B as Background worker
    participant V as Voice provider

    W->>Web: Record audio and consent
    Web->>API: Submit voice extraction request
    API->>DB: Create extraction job with expiry and ownership
    API-->>Web: Extraction ID / pending state
    B->>DB: Claim pending job
    B->>V: Send consented audio
    V-->>B: Transcript and/or extraction result
    B->>B: Validate output against strict field schema
    B->>DB: Store proposed fields, confidence, provider version
    B->>DB: Schedule raw-audio deletion
    Web->>API: Poll extraction status
    API-->>Web: Proposed editable fields
    W->>Web: Correct and confirm values
    Web->>API: Save ordinary profile draft
```

**Safety rule:** malformed or unsupported provider output fails validation. It must not be published, treated as verified, or silently inserted into unrelated fields.

### 13.5 Completion and reviews

1. A participant initiates completion.
2. Hiring validates state and participant membership.
3. The other participant confirms, or an approved timeout/policy resolves the pending state.
4. Completion and review rights commit atomically.
5. Outbox events trigger review notifications and work-history projections.
6. Review submissions remain hidden during the blind period.
7. A scheduled or event-driven publisher releases eligible reviews.
8. Reputation aggregates refresh reliably and can be rebuilt from source reviews.

### 13.6 Admin moderation

1. Admin opens a report through an authorized query.
2. API checks moderator permission and case scope.
3. Sensitive details are returned only as required for that role.
4. Admin submits a decision and mandatory reason.
5. Domain service applies the action and writes an audit event in the same transaction.
6. Outbox records participant-safe notifications.
7. The admin UI refreshes from authoritative state.
8. Internal notes are never returned in public profile/job/review APIs.

### 13.7 Instant dispatch (first-to-accept) **[Assumption A-01, A-21]**

The report (§1.5, §4.3) specifies Instant dispatch as: notify the top five nearby workers, assign the first to accept, widen the radius once if nobody accepts, then fall back to the ranked list. Section 13.3 (customer selects from respondents) remains valid as the **fallback path** and for customers who prefer to choose. Both paths use the same opening-reservation invariant.

```mermaid
sequenceDiagram
    actor C as Customer
    participant API as Hiring API
    participant M as Matching
    participant DB as PostgreSQL
    participant Q as Job queue / worker
    actor W1 as Worker 1
    actor W2 as Worker 2

    C->>API: POST /jobs/{id}/publish (INSTANT)
    API->>DB: Commit job, position, revision
    API->>M: top_candidates_for_dispatch(position, limit=5, radius=R)
    M-->>API: [W1..W5] (hard filters + score)
    API->>DB: Insert dispatch_round #1 + 5 offers (SENT, expires_at=now+10m)
    API->>DB: Enqueue notifications + dispatch.round_timeout(run_at=expires_at)
    API-->>C: 201 Published, dispatch status ACTIVE
    Q-->>W1: In-app alert
    Q-->>W2: In-app alert
    par Both accept at the same moment
        W1->>API: POST /offers/{o1}/accept
        W2->>API: POST /offers/{o2}/accept
    end
    API->>DB: UPDATE job_positions SET filled_count+1 WHERE filled_count < openings (W1 wins)
    API->>DB: Assignment CONFIRMED for W1, other round offers -> CANCELLED (reason FILLED)
    API-->>W1: 200 Assignment confirmed
    API->>DB: W2's update matches 0 rows
    API-->>W2: 409 POSITION_ALREADY_FILLED
    Q-->>C: "Ramesh accepted. Call / WhatsApp now available"
```

**Rules:**

| Rule | Value / behaviour |
|---|---|
| Round size | Top 5 eligible workers by match score (`INSTANT_DISPATCH_BATCH=5`) |
| Response window | 10 minutes per round (`INSTANT_RESPONSE_WINDOW_MIN=10`) |
| Accepting | The worker's accept is their confirmation; the customer's publish is the customer's agreement to the posted terms. The assignment is created directly in `CONFIRMED`. |
| Round timeout with no acceptance | Round 2: radius × 1.5 (`INSTANT_RADIUS_WIDEN_FACTOR=1.5`), next 5 workers not yet offered. Only one widening (report §4.3). |
| After round 2 times out | Dispatch status `FALLBACK`. The customer sees the full ranked list and can invite individuals (offer flow) or wait for applications (13.3 path). |
| Job expiry | Instant jobs expire 2 hours after publication if unfilled (`INSTANT_JOB_TTL_MIN=120`); all open offers expire. |
| Customer cancels | All open offers → `CANCELLED`; workers notified. |
| Worker declines | Offer → `DECLINED`. No replacement mid-round; the next round covers it. |
| Eligibility re-check on accept | Worker still available-now, not suspended, not blocked, job still `OPEN`. Otherwise `409 OFFER_NO_LONGER_VALID`. |
| Availability after assignment | Worker's available-now is switched off automatically when an Instant assignment is confirmed (they can re-enable it). |

### 13.8 Opening allocation policy (resolves the open point in 13.3) **[Assumption A-10, A-22]**

- An opening is **reserved** at the moment of selection (customer selects an application), offer acceptance (worker accepts an invitation), or first acceptance in Instant dispatch.
- `job_positions.filled_count` counts assignments in `PENDING_CONFIRMATION`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETION_PENDING` and `COMPLETED`. It is decremented only when an assignment moves to `CANCELLED` (or expires) and the job is still open and feasible.
- A pending reservation has a deadline (`assignments.confirm_by`):

| Demand type | Who must still confirm | Confirmation window |
|---|---|---|
| Instant (dispatch path) | Nobody; created `CONFIRMED` | n/a |
| Instant (customer-selects path) | Worker | 15 minutes |
| Project | Worker | 48 hours |
| Employment | Worker | 72 hours |

- The job `hiring.expire_pending_assignments` (every minute) cancels expired pending assignments with reason `CONFIRMATION_TIMEOUT` and releases the opening in the same transaction.
- The reservation SQL (owned by `jobs.public.reserve_opening`):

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
-- 0 rows returned => POSITION_ALREADY_FILLED. The CHECK (filled_count <= openings)
-- constraint is a second line of defence if a future code path forgets the predicate.
```

The job's own status is then recomputed from its positions in the same transaction: all positions `FILLED` → job `FILLED`; any filled → `PARTIALLY_FILLED`; otherwise `OPEN`.

### 13.9 State machines (authoritative transition tables)

Implemented in each module's `domain.py` as a `dict[State, set[State]]` plus guard functions. Any transition not listed is rejected with `409 INVALID_STATE_TRANSITION`.

**Job (`jobs.status`)**

| From | To | Trigger | Actor |
|---|---|---|---|
| `DRAFT` | `OPEN` | Publish passes validation | Owner |
| `OPEN` | `PARTIALLY_FILLED` / `FILLED` | Opening reserved | System (hiring) |
| `PARTIALLY_FILLED` | `OPEN` / `FILLED` | Opening released / reserved | System |
| `FILLED` | `PARTIALLY_FILLED` | Opening released while job still feasible | System |
| `OPEN`, `PARTIALLY_FILLED`, `FILLED` | `IN_PROGRESS` | First assignment moves to `IN_PROGRESS` | System |
| `IN_PROGRESS` | `COMPLETED` | All non-cancelled assignments `COMPLETED` | System |
| `OPEN`, `PARTIALLY_FILLED` | `CLOSED` | Owner stops accepting responses (existing assignments continue) | Owner |
| `OPEN`, `PARTIALLY_FILLED` | `EXPIRED` | `expires_at` passed | Scheduler |
| `DRAFT`, `OPEN`, `PARTIALLY_FILLED`, `FILLED` | `CANCELLED` | Owner cancels with reason; open assignments are cancelled with notifications | Owner |
| any except `DRAFT` | `SUSPENDED` | Moderation | Admin (`jobs.moderate`) |
| `SUSPENDED` | previous state | Restore | Admin |
| `CLOSED`, `EXPIRED`, `CANCELLED` | new job copy in `DRAFT` | Repost (creates a new job, links `reposted_from_id`) | Owner |

**Position (`job_positions.status`)**: `OPEN` → `PARTIALLY_FILLED` → `FILLED`, and back down on release; `CLOSED` when the job closes/cancels/expires.

**Application**

| From | To | Trigger |
|---|---|---|
| (none) | `SUBMITTED` | Worker applies (`POST /positions/{id}/applications`) |
| `SUBMITTED` | `SHORTLISTED` | Owner shortlists |
| `SUBMITTED`, `SHORTLISTED` | `SELECTED` | Owner selects (reserves opening, creates pending assignment) |
| `SUBMITTED`, `SHORTLISTED` | `REJECTED` | Owner rejects (optional safe feedback code) |
| `SUBMITTED`, `SHORTLISTED` | `WITHDRAWN` | Worker withdraws |
| `SUBMITTED`, `SHORTLISTED` | `EXPIRED` | Job closes/expires/fills completely |
| `SELECTED` | `WITHDRAWN` | Worker declines the pending assignment (assignment → `CANCELLED`) |

**Offer**

| From | To | Trigger |
|---|---|---|
| (none) | `SENT` | Owner invites, or Instant dispatch round |
| `SENT` | `ACCEPTED` | Worker accepts before `expires_at` and an opening is reserved |
| `SENT` | `DECLINED` | Worker declines |
| `SENT` | `CANCELLED` | Owner cancels, job cancelled, or position filled by someone else |
| `SENT` | `EXPIRED` | `expires_at` passed (Instant: 10 min; Project/Employment: 72 h) |

**Assignment**

| From | To | Trigger | Actor |
|---|---|---|---|
| (none) | `PENDING_CONFIRMATION` | Owner selects an application (worker has not yet agreed to the final terms) | System |
| (none) | `CONFIRMED` | Worker accepts an offer (Instant dispatch or invitation): the owner proposed the terms, the worker's acceptance confirms them | System |
| `PENDING_CONFIRMATION` | `CONFIRMED` | Worker confirms terms | Worker |
| `PENDING_CONFIRMATION` | `CANCELLED` | Worker declines, owner withdraws, or `confirm_by` passes | Either / scheduler |
| `CONFIRMED` | `IN_PROGRESS` | Either participant taps Start (or scheduled start time passes and either opens it) | Either |
| `CONFIRMED`, `IN_PROGRESS` | `CANCELLED` | Either participant cancels with a reason code | Either |
| `CONFIRMED` | `NO_SHOW_REVIEW` | A participant reports a no-show (creates a report) | Either |
| `IN_PROGRESS` | `COMPLETION_PENDING` | One participant marks finished | Either |
| `COMPLETION_PENDING` | `COMPLETED` | Other participant confirms; or no response within 72 h (auto-confirm, `COMPLETION_AUTO_CONFIRM_HOURS=72`) | Other / scheduler |
| `COMPLETION_PENDING` | `DISPUTED` | Other participant disagrees (creates a report) | Other |
| `DISPUTED`, `NO_SHOW_REVIEW` | `COMPLETED` / `CANCELLED` | Admin resolution with reason | Admin (`reports.resolve`) |

`COMPLETED` creates two `review_rights` rows in the same transaction (v0.1 §14.3).

**Review**

| From | To | Trigger |
|---|---|---|
| (right exists) | `SUBMITTED` (hidden) | Participant submits within 7 days of completion |
| `SUBMITTED` | `PUBLISHED` | Other participant has also submitted, or the 7-day window closes (`reviews.publish_due`, every 15 min) |
| `PUBLISHED` | `HIDDEN` | Moderator hides pending investigation |
| `HIDDEN` | `PUBLISHED` / `REMOVED` | Moderator decision with reason |
| `PUBLISHED` | `REMOVED` | Moderator removes for policy violation |

**Report**: `OPEN` → `ASSIGNED` → (`AWAITING_INFO` ↔ `ASSIGNED`) → `RESOLVED` or `DISMISSED`. Resolution records an outcome code: `NO_ACTION`, `CONTENT_REMOVED`, `WARNING`, `JOB_SUSPENDED`, `ACCOUNT_SUSPENDED`, `VERIFICATION_REVOKED`, `UNRESOLVED`.

**Verification record**: `NOT_STARTED` → `PENDING` → `VERIFIED` or `REJECTED`; `VERIFIED` → `EXPIRED` (time) or `REVOKED` (admin). In the MVP every identity/address/skill record carries `is_mock = true` (spec §13.5).

**Voice extraction**: `PENDING` → `TRANSCRIBING` → `EXTRACTING` → `SUCCEEDED` | `FAILED`; any → `ABANDONED` (user cancels or 24 h without confirmation; triggers audio deletion).

**Privacy request**: `SUBMITTED` → `VERIFIED` (re-auth done) → `IN_PROGRESS` → `COMPLETED` | `REJECTED` (with reason, e.g. active legal hold).

**Background job**: `PENDING` → `RUNNING` → `SUCCEEDED` | `RETRY` → … | `DEAD`.

### 13.10 Project hiring with multiple positions

Example from spec §8.3: "House renovation: 3 bricklayers + 2 helpers, 45 days, ₹900/day, food provided".

1. One `jobs` row (`PROJECT`) and two `job_positions` rows (`bricklayer`, openings 3; `helper`, openings 2), each with its own compensation.
2. Workers apply to a specific position. The candidate screen groups applicants by position, ranked by match score for that position.
3. Each selection reserves one opening on its position independently (13.8). The bricklayer position can be `FILLED` while helpers are still `OPEN`; the job is `PARTIALLY_FILLED` until both are filled.
4. Each worker has their own assignment, confirmation deadline, completion and pair of review rights (REV-005).
5. Repeat hire: from a completed assignment, "Invite again" pre-fills an offer for a new job to the same worker; a confirmed assignment between the same pair sets `assignments.is_repeat_hire = true` (feeds the repeat-hire KPI and reputation).

### 13.11 Cancellation and no-show handling

| Situation | Effect on opening | Effect on reputation | Notifications |
|---|---|---|---|
| Worker declines pending assignment | Released | None | Owner |
| Either cancels `CONFIRMED` > 24 h before start | Released if job still open | None; cancellation counted privately | Other participant |
| Either cancels < 24 h before start or `IN_PROGRESS` | Released if feasible | Recorded as late cancellation; affects public reliability only after admin confirms pattern (REV-013) | Other participant; admin if reason is a safety category |
| No-show reported | Held until resolution | None until admin resolves (HIRE-010) | Accused party asked to respond within 48 h |
| Admin upholds no-show | Released | `reliability_flags +1` on the subject's aggregate | Both, with safe outcome text |

Cancellation reason codes: `SCHEDULE_CONFLICT`, `FOUND_OTHER_WORK`, `FOUND_OTHER_WORKER`, `JOB_NO_LONGER_NEEDED`, `TERMS_CHANGED`, `SAFETY_CONCERN`, `OTHER` (free text ≤ 300 chars, moderated).

### 13.12 Account deletion sequence

```mermaid
sequenceDiagram
    actor U as User
    participant API as Privacy API
    participant DB as PostgreSQL
    participant Q as Worker
    U->>API: POST /me/deletion-requests (recent OTP auth required)
    API->>DB: Check active assignments
    alt Active assignments exist
        API-->>U: 409 ACTIVE_ASSIGNMENTS (list to complete or cancel)
    else None
        API->>DB: privacy_request SUBMITTED->VERIFIED, profile paused, jobs closed, discovery off
        API->>DB: Enqueue privacy.execute_deletion(run_at = now + 14 days grace)
        API-->>U: 202 Scheduled for <date>, can cancel until then
    end
    Q->>DB: (after grace) delete phone, name, media objects, voice data, sessions
    Q->>DB: Replace reviewer/subject display with "Deleted user", keep assignment and review rows for integrity
    Q->>DB: Audit record (no personal content), request COMPLETED
```

Grace period 14 days **[Assumption, matches spec §8.8 "proposed grace period"]**. The user can cancel during the grace period by signing in.

### 13.13 Session refresh with rotation and reuse detection

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Identity API
    participant D as Database
    B->>A: POST /auth/refresh (cookie: rt = sid.secret1, header X-CSRF-Token)
    A->>D: Load session sid, compare hash(secret1) with current_hash
    alt Matches and session active
        A->>D: current_hash = hash(secret2), previous_hash = hash(secret1), last_used_at = now
        A-->>B: 200 {access_token (15 min)} + Set-Cookie rt = sid.secret2
    else Matches previous_hash (token reuse)
        A->>D: Revoke whole session family, audit SECURITY.REFRESH_REUSE
        A-->>B: 401 SESSION_REVOKED
    else Session revoked/expired/idle > 7 days
        A-->>B: 401 SESSION_EXPIRED
    end
```

A 10-second grace allows the immediately previous secret to be used once more (two browser tabs refreshing at the same moment) without triggering reuse detection.

### 13.14 Employment assignments and reviews **[Assumption A-29]**

Employment can last months, so "completed" must not be implied by onboarding (spec §8.4). In the MVP:

- The assignment goes `CONFIRMED` → `IN_PROGRESS` when the worker starts.
- It becomes `COMPLETED` only when a participant records that the engagement ended (and the other confirms, or 72 h auto-confirm).
- Reviews unlock only then. For the demonstration, reviews are shown on Instant and Project assignments.
- A "30-day check-in review" is a documented future enhancement, not an MVP feature.

---

## 14. Data Architecture and Consistency

### 14.1 Storage roles

| Store | Role | Not used for |
|---|---|---|
| PostgreSQL | Authoritative users, profiles, jobs, hiring, trust, consent, audit metadata | Raw large media or uncontrolled analytics payloads |
| PostGIS | Worker/job geography, distance and service-area retrieval | Public exact-address responses |
| Media storage | Portfolio/job objects and temporary consented voice objects | Business status or ownership truth |
| Logs/metrics | Operational diagnosis | Audit-grade business history or review analytics source |
| Analytics projections | Aggregated product and funnel reporting | Authoritative assignment/review state |

### 14.2 Consistency classes

| Data/action | Consistency requirement | Mechanism |
|---|---|---|
| Position opening and assignment | Strong | Database transaction and locking |
| Job revision and publication | Strong | Transaction and version checks |
| Review right after completion | Strong | Same transaction/application invariant |
| One review per participant | Strong | Unique constraint plus state validation |
| Admin role grant and audit | Strong | Same transaction |
| Notification after business change | Eventual | Transactional outbox and retries |
| Completed-job/reputation aggregate | Eventual but rebuildable | Source records plus reliable projection |
| Analytics dashboard | Eventual | Approved events/queries and aggregation |
| Voice extraction status | Eventual to polling client | Persisted background-job state |

### 14.3 Transaction boundaries

A transaction must encompass all writes whose partial completion would create a false business state. Examples:

- Publish job + positions + revision + outbox event.
- Select candidate + reserve/consume opening + assignment event + outbox.
- Complete assignment + review rights + outbox.
- Moderate content + moderation status + audit + outbox.
- Grant/revoke admin role + audit.

External HTTP calls must not occur inside these database transactions.

### 14.4 Concurrency controls

- **Row locking:** final-opening selection and other scarce-resource transitions.
- **Unique constraints:** idempotent one-per-user resources and review rights.
- **Optimistic versions:** job/profile edits and admin decisions where stale overwrites are possible.
- **Idempotency keys:** client retries on commands.
- **Atomic status predicates:** updates that require the current state to match the expected state.
- **Short transactions:** reduce lock contention and avoid provider calls while locks are held.

### 14.5 Idempotency

An idempotency record should include:

- Actor and operation.
- Client-provided key.
- Request fingerprint.
- Stored response or resulting resource reference.
- Expiry.
- Conflict behavior if the same key is reused with a different request.

Retries with the same operation and payload return the original outcome. Reusing a key for a different payload is rejected.

### 14.6 Data versioning

Version the following independently:

- API contracts.
- Job revisions.
- Assignment accepted terms.
- Consent notices.
- Matching weights/scoring logic.
- Review moderation state.
- Provider extraction output schema.

A version number without stored meaning is insufficient; the corresponding configuration or immutable revision must be recoverable.

### 14.7 Deletion and retention architecture

- Retention policies are implemented as explicit, monitored cleanup jobs.
- Media deletion includes storage objects as well as database references.
- Account deletion stops discovery before final cleanup.
- Audit and assignment records retained for integrity are minimized or anonymized according to approved policy.
- Backups follow a documented expiry cycle; deletion documentation must not imply immediate erasure from immutable backups.
- Raw voice has a shorter lifecycle than profile fields.

### 14.8 Migration architecture

- Reviewed, versioned migrations are the only schema-change path.
- Use expand/migrate/contract for backward-compatible releases.
- Avoid renaming/removing columns in the same release that old code still uses.
- Large backfills run in resumable batches.
- Migration tests cover empty installation and upgrade from the supported previous release.
- Demo seeds are repeatable and separate from migrations.

### 14.9 Reference schema (implementation baseline)

This is the design the first Alembic migrations are written from (see 2.4). Conventions used by every table:

- `id UUID PRIMARY KEY` generated in the application as UUIDv7 **[A-12]**.
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()` (updated by the ORM).
- `version INTEGER NOT NULL DEFAULT 1` on editable resources (optimistic concurrency).
- Enumerations are `TEXT` with a `CHECK (col IN (...))` constraint, not PostgreSQL `ENUM` types, so adding a value is a simple migration.
- Money is `BIGINT` paise with `CHECK (>= 0)` **[A-11]**.
- Geography is `geography(Point, 4326)` with a GiST index.
- Demo/seed rows carry `is_demo BOOLEAN NOT NULL DEFAULT false` on `users` and `jobs` so analysts can exclude them (spec §16.5).

Columns `id`, `created_at`, `updated_at` are omitted below for brevity unless they matter.

#### Identity and access

```sql
CREATE TABLE users (
  id                 UUID PRIMARY KEY,
  phone_e164         TEXT UNIQUE,                 -- NULL after deletion/anonymisation
  phone_hash         BYTEA NOT NULL UNIQUE,       -- HMAC-SHA256(pepper, phone) for lookups/rate limits
  display_name       TEXT CHECK (char_length(display_name) BETWEEN 2 AND 60),
  locale             TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en','hi')),
  status             TEXT NOT NULL DEFAULT 'ACTIVE'
                     CHECK (status IN ('ACTIVE','SUSPENDED','DEACTIVATED','PENDING_DELETION','DELETED')),
  phone_verified_at  TIMESTAMPTZ,
  is_demo            BOOLEAN NOT NULL DEFAULT false,
  version            INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE user_capabilities (                  -- marketplace roles (spec §5.1)
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capability  TEXT NOT NULL CHECK (capability IN ('WORKER','DEMAND')),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, capability)
);

CREATE TABLE admin_role_grants (                  -- admin roles are separate (spec §5.1)
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id),
  role        TEXT NOT NULL CHECK (role IN ('SUPPORT','MODERATOR','VERIFICATION_REVIEWER',
                                            'ANALYST','TECH_ADMIN','SUPER_ADMIN')),
  granted_by  UUID NOT NULL REFERENCES users(id),
  reason      TEXT NOT NULL,
  revoked_at  TIMESTAMPTZ,
  revoked_by  UUID REFERENCES users(id)
);
CREATE UNIQUE INDEX uq_active_admin_role ON admin_role_grants(user_id, role) WHERE revoked_at IS NULL;

CREATE TABLE otp_challenges (
  id            UUID PRIMARY KEY,
  phone_hash    BYTEA NOT NULL,
  code_hash     BYTEA NOT NULL,                   -- HMAC-SHA256(pepper, challenge_id || code)
  purpose       TEXT NOT NULL CHECK (purpose IN ('SIGN_IN','REAUTH')),
  expires_at    TIMESTAMPTZ NOT NULL,             -- created_at + 5 min
  attempts      SMALLINT NOT NULL DEFAULT 0 CHECK (attempts <= 5),
  consumed_at   TIMESTAMPTZ,
  ip_hash       BYTEA,                            -- for abuse limits, not identity
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_otp_phone_created ON otp_challenges(phone_hash, created_at DESC);

CREATE TABLE auth_sessions (
  id              UUID PRIMARY KEY,               -- "sid" claim
  user_id         UUID NOT NULL REFERENCES users(id),
  current_hash    BYTEA NOT NULL,                 -- hash of current refresh secret
  previous_hash   BYTEA,                          -- for reuse detection (13.13)
  rotated_at      TIMESTAMPTZ,
  user_agent      TEXT,                           -- truncated to 200 chars, for "your devices"
  last_used_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  absolute_expiry TIMESTAMPTZ NOT NULL,           -- created_at + 30 days
  recent_auth_at  TIMESTAMPTZ NOT NULL,           -- last OTP verification (19.10)
  revoked_at      TIMESTAMPTZ,
  revoked_reason  TEXT
);
CREATE INDEX ix_sessions_user_active ON auth_sessions(user_id) WHERE revoked_at IS NULL;
```

#### Catalogue

```sql
CREATE TABLE trades (
  code        TEXT PRIMARY KEY,                   -- 'plumber', 'electrician', ...
  label_en    TEXT NOT NULL,
  label_hi    TEXT NOT NULL,
  synonyms    TEXT[] NOT NULL DEFAULT '{}',       -- 'mistri','raj mistri' -> mason (voice + search)
  is_active   BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE skills (
  code        TEXT PRIMARY KEY,                   -- 'pipe_repair', 'leak_fixing', 'wiring', ...
  trade_code  TEXT NOT NULL REFERENCES trades(code),
  label_en    TEXT NOT NULL,
  label_hi    TEXT NOT NULL
);

CREATE TABLE localities (
  id           UUID PRIMARY KEY,
  name_en      TEXT NOT NULL,                     -- 'Sector 14, Gurugram'
  name_hi      TEXT NOT NULL,
  city         TEXT NOT NULL,
  state        TEXT NOT NULL,
  centroid     geography(Point,4326) NOT NULL,
  is_active    BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX ix_localities_centroid ON localities USING gist(centroid);
CREATE INDEX ix_localities_name_trgm ON localities USING gin (name_en gin_trgm_ops); -- needs pg_trgm
```

#### Worker profile and availability

```sql
CREATE TABLE worker_profiles (
  id                 UUID PRIMARY KEY,
  user_id            UUID NOT NULL UNIQUE REFERENCES users(id),   -- one profile per user
  display_name       TEXT NOT NULL,
  bio                TEXT CHECK (char_length(bio) <= 500),
  photo_media_id     UUID REFERENCES media_objects(id),
  locality_id        UUID NOT NULL REFERENCES localities(id),     -- public, approximate
  base_location      geography(Point,4326) NOT NULL,             -- protected, never returned publicly
  display_location   geography(Point,4326) NOT NULL,             -- base snapped to ~500 m grid (20.4)
  service_radius_km  NUMERIC(4,1) NOT NULL CHECK (service_radius_km BETWEEN 1 AND 50),
  publication_state  TEXT NOT NULL DEFAULT 'DRAFT'
                     CHECK (publication_state IN ('DRAFT','PUBLISHED','PAUSED','SUSPENDED')),
  published_at       TIMESTAMPTZ,
  preferences        JSONB NOT NULL DEFAULT '{}',  -- food/accommodation/transport/shift (PROF-013)
  source             TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','VOICE_ASSISTED')),
  version            INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX ix_worker_base_loc ON worker_profiles USING gist(base_location)
  WHERE publication_state = 'PUBLISHED';

CREATE TABLE worker_trades (
  worker_id            UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  trade_code           TEXT NOT NULL REFERENCES trades(code),
  is_primary           BOOLEAN NOT NULL DEFAULT false,
  experience_years     SMALLINT NOT NULL CHECK (experience_years BETWEEN 0 AND 60),
  skill_level          TEXT CHECK (skill_level IN ('HELPER','SEMI_SKILLED','SKILLED','EXPERT')),
  expected_daily_paise   BIGINT CHECK (expected_daily_paise >= 0),
  expected_monthly_paise BIGINT CHECK (expected_monthly_paise >= 0),
  wage_negotiable      BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (worker_id, trade_code)
);
CREATE UNIQUE INDEX uq_one_primary_trade ON worker_trades(worker_id) WHERE is_primary;
CREATE INDEX ix_worker_trades_trade ON worker_trades(trade_code);

CREATE TABLE worker_skills (
  worker_id   UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  skill_code  TEXT NOT NULL REFERENCES skills(code),
  PRIMARY KEY (worker_id, skill_code)
);

CREATE TABLE worker_availability (
  worker_id              UUID PRIMARY KEY REFERENCES worker_profiles(id) ON DELETE CASCADE,
  available_now_until    TIMESTAMPTZ,              -- NULL = not available now (PROF-012)
  weekly_schedule        JSONB NOT NULL DEFAULT '{}', -- {"mon":[["09:00","18:00"]], ...} IST
  status_note            TEXT CHECK (char_length(status_note) <= 120),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_avail_now ON worker_availability(available_now_until)
  WHERE available_now_until IS NOT NULL;

CREATE TABLE worker_unavailable_ranges (           -- future date ranges when busy/available
  id          UUID PRIMARY KEY,
  worker_id   UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('AVAILABLE','UNAVAILABLE')),
  during      TSTZRANGE NOT NULL,
  EXCLUDE USING gist (worker_id WITH =, during WITH &&)   -- needs btree_gist
);

CREATE TABLE portfolio_items (
  id                UUID PRIMARY KEY,
  worker_id         UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  media_id          UUID NOT NULL REFERENCES media_objects(id),
  trade_code        TEXT REFERENCES trades(code),
  caption           TEXT CHECK (char_length(caption) <= 200),
  source            TEXT NOT NULL CHECK (source IN ('SELF_DECLARED','PLATFORM_ASSIGNMENT')),
  assignment_id     UUID REFERENCES assignments(id),
  moderation_state  TEXT NOT NULL DEFAULT 'VISIBLE'
                    CHECK (moderation_state IN ('VISIBLE','HIDDEN','REMOVED'))
);
```

`demand_profiles` (user_id unique, display_name, optional business_name, locality_id) is intentionally minimal in the MVP.

#### Jobs and positions

```sql
CREATE TABLE jobs (
  id                   UUID PRIMARY KEY,
  owner_id             UUID NOT NULL REFERENCES users(id),
  demand_type          TEXT NOT NULL CHECK (demand_type IN ('INSTANT','PROJECT','EMPLOYMENT')),
  status               TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','OPEN',
                        'PARTIALLY_FILLED','FILLED','IN_PROGRESS','COMPLETED','CLOSED',
                        'CANCELLED','EXPIRED','SUSPENDED')),
  status_before_suspension TEXT,
  current_revision_id  UUID,                      -- FK added after job_revisions exists
  locality_id          UUID NOT NULL REFERENCES localities(id),
  location             geography(Point,4326) NOT NULL,   -- protected exact point
  display_location     geography(Point,4326) NOT NULL,   -- snapped (20.4)
  address_line         TEXT,                     -- participant-only after confirmation
  search_radius_km     NUMERIC(4,1) NOT NULL DEFAULT 10,
  start_at             TIMESTAMPTZ,
  arrive_within_min    SMALLINT,                 -- INSTANT only (30/60/120)
  duration_days        SMALLINT,                 -- PROJECT
  employment_type      TEXT CHECK (employment_type IN ('FULL_TIME','PART_TIME','CONTRACT')),
  published_at         TIMESTAMPTZ,
  expires_at           TIMESTAMPTZ,
  reposted_from_id     UUID REFERENCES jobs(id),
  is_demo              BOOLEAN NOT NULL DEFAULT false,
  version              INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT instant_fields CHECK (demand_type <> 'INSTANT' OR arrive_within_min IS NOT NULL),
  CONSTRAINT project_fields CHECK (demand_type <> 'PROJECT' OR (duration_days > 0 AND start_at IS NOT NULL)),
  CONSTRAINT employment_fields CHECK (demand_type <> 'EMPLOYMENT' OR employment_type IS NOT NULL)
);
CREATE INDEX ix_jobs_open_loc ON jobs USING gist(location) WHERE status IN ('OPEN','PARTIALLY_FILLED');
CREATE INDEX ix_jobs_status_created ON jobs(status, created_at DESC);
CREATE INDEX ix_jobs_type_status ON jobs(demand_type, status);
CREATE INDEX ix_jobs_owner ON jobs(owner_id, created_at DESC);

CREATE TABLE job_revisions (                     -- immutable once inserted
  id             UUID PRIMARY KEY,
  job_id         UUID NOT NULL REFERENCES jobs(id),
  revision_no    INTEGER NOT NULL,
  content        JSONB NOT NULL,                 -- title, description, schedule, benefits, positions snapshot
  is_material_change BOOLEAN NOT NULL,           -- JOB-008: notify affected participants
  created_by     UUID NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, revision_no)
);

CREATE TABLE job_positions (
  id                  UUID PRIMARY KEY,
  job_id              UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  trade_code          TEXT NOT NULL REFERENCES trades(code),
  required_skills     TEXT[] NOT NULL DEFAULT '{}',
  openings            SMALLINT NOT NULL CHECK (openings BETWEEN 1 AND 100),
  filled_count        SMALLINT NOT NULL DEFAULT 0,
  min_experience_years SMALLINT NOT NULL DEFAULT 0,
  pay_paise           BIGINT NOT NULL CHECK (pay_paise > 0),
  pay_unit            TEXT NOT NULL CHECK (pay_unit IN ('HOUR','DAY','MONTH','JOB')),
  pay_negotiable      BOOLEAN NOT NULL DEFAULT false,
  status              TEXT NOT NULL DEFAULT 'OPEN'
                      CHECK (status IN ('OPEN','PARTIALLY_FILLED','FILLED','CLOSED')),
  version             INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT fill_bounds CHECK (filled_count >= 0 AND filled_count <= openings)  -- HIRE-007
);
CREATE INDEX ix_positions_trade_open ON job_positions(trade_code) WHERE status IN ('OPEN','PARTIALLY_FILLED');
```

Demand-type rules not expressible as constraints (Instant has exactly one position with `openings = 1`; Employment uses `pay_unit = 'MONTH'`; Project uses `DAY` or `JOB`) live in `jobs/domain.py::validate_for_publication` (QAS-08).

#### Hiring

```sql
CREATE TABLE applications (
  id            UUID PRIMARY KEY,
  position_id   UUID NOT NULL REFERENCES job_positions(id),
  job_id        UUID NOT NULL REFERENCES jobs(id),
  worker_user_id UUID NOT NULL REFERENCES users(id),
  status        TEXT NOT NULL CHECK (status IN ('SUBMITTED','SHORTLISTED','SELECTED',
                                                'REJECTED','WITHDRAWN','EXPIRED')),
  message       TEXT CHECK (char_length(message) <= 300),
  match_event_id UUID,                          -- score at application time (explainability)
  version       INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX uq_active_application ON applications(position_id, worker_user_id)
  WHERE status IN ('SUBMITTED','SHORTLISTED','SELECTED');

CREATE TABLE dispatch_rounds (                  -- Instant dispatch (13.7)
  id           UUID PRIMARY KEY,
  job_id       UUID NOT NULL REFERENCES jobs(id),
  round_no     SMALLINT NOT NULL CHECK (round_no IN (1,2)),
  radius_km    NUMERIC(4,1) NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('ACTIVE','FILLED','TIMED_OUT','CANCELLED')),
  expires_at   TIMESTAMPTZ NOT NULL,
  UNIQUE (job_id, round_no)
);

CREATE TABLE offers (
  id             UUID PRIMARY KEY,
  position_id    UUID NOT NULL REFERENCES job_positions(id),
  job_id         UUID NOT NULL REFERENCES jobs(id),
  worker_user_id UUID NOT NULL REFERENCES users(id),
  sent_by        UUID REFERENCES users(id),     -- NULL when sent by dispatch
  dispatch_round_id UUID REFERENCES dispatch_rounds(id),
  status         TEXT NOT NULL CHECK (status IN ('SENT','ACCEPTED','DECLINED','CANCELLED','EXPIRED')),
  expires_at     TIMESTAMPTZ NOT NULL,
  responded_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_open_offer ON offers(position_id, worker_user_id) WHERE status = 'SENT';
CREATE INDEX ix_offers_worker ON offers(worker_user_id, status, expires_at);

CREATE TABLE assignments (
  id                 UUID PRIMARY KEY,
  position_id        UUID NOT NULL REFERENCES job_positions(id),
  job_id             UUID NOT NULL REFERENCES jobs(id),
  terms_revision_id  UUID NOT NULL REFERENCES job_revisions(id),   -- JOB-009
  worker_user_id     UUID NOT NULL REFERENCES users(id),
  demand_user_id     UUID NOT NULL REFERENCES users(id),
  origin             TEXT NOT NULL CHECK (origin IN ('APPLICATION','OFFER','DISPATCH')),
  application_id     UUID REFERENCES applications(id),
  offer_id           UUID REFERENCES offers(id),
  status             TEXT NOT NULL CHECK (status IN ('PENDING_CONFIRMATION','CONFIRMED',
                      'IN_PROGRESS','COMPLETION_PENDING','COMPLETED','CANCELLED','DISPUTED','NO_SHOW_REVIEW')),
  confirm_by         TIMESTAMPTZ,
  completion_initiated_by UUID REFERENCES users(id),
  completion_initiated_at TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  cancel_reason      TEXT,
  is_repeat_hire     BOOLEAN NOT NULL DEFAULT false,
  version            INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT different_parties CHECK (worker_user_id <> demand_user_id)
);
CREATE INDEX ix_assign_worker ON assignments(worker_user_id, status);
CREATE INDEX ix_assign_demand ON assignments(demand_user_id, status);
CREATE INDEX ix_assign_confirm_by ON assignments(confirm_by) WHERE status = 'PENDING_CONFIRMATION';
CREATE UNIQUE INDEX uq_live_assignment ON assignments(position_id, worker_user_id)
  WHERE status NOT IN ('CANCELLED');           -- one live assignment per worker per position

CREATE TABLE assignment_events (               -- HIRE-014, append-only
  id            UUID PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES assignments(id),
  actor_id      UUID REFERENCES users(id),     -- NULL = system/scheduler
  from_status   TEXT,
  to_status     TEXT NOT NULL,
  reason_code   TEXT,
  note          TEXT CHECK (char_length(note) <= 300),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Trust: verification, reviews, safety

```sql
CREATE TABLE verification_records (
  id              UUID PRIMARY KEY,
  subject_user_id UUID NOT NULL REFERENCES users(id),
  kind            TEXT NOT NULL CHECK (kind IN ('PHONE','IDENTITY','ADDRESS','SKILL','WORK_HISTORY','BACKGROUND')),
  status          TEXT NOT NULL CHECK (status IN ('NOT_STARTED','PENDING','VERIFIED','REJECTED','EXPIRED','REVOKED')),
  evidence_type   TEXT,                          -- 'OTP','MOCK_AADHAAR','SELF_DECLARED','MOCK_ITI_CERT', ...
  is_mock         BOOLEAN NOT NULL,
  reviewer_id     UUID REFERENCES users(id),
  decided_at      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  CONSTRAINT mvp_mock_only CHECK (kind IN ('PHONE','WORK_HISTORY') OR is_mock = true),  -- TRUST-002
  CONSTRAINT no_background CHECK (kind <> 'BACKGROUND' OR status = 'NOT_STARTED')        -- TRUST-005
);
CREATE UNIQUE INDEX uq_verification_kind ON verification_records(subject_user_id, kind);

CREATE TABLE review_rights (
  id              UUID PRIMARY KEY,
  assignment_id   UUID NOT NULL REFERENCES assignments(id),
  reviewer_id     UUID NOT NULL REFERENCES users(id),
  subject_id      UUID NOT NULL REFERENCES users(id),
  direction       TEXT NOT NULL CHECK (direction IN ('DEMAND_REVIEWS_WORKER','WORKER_REVIEWS_DEMAND')),
  window_closes_at TIMESTAMPTZ NOT NULL,         -- completed_at + 7 days (REV-006)
  UNIQUE (assignment_id, reviewer_id)
);

CREATE TABLE reviews (
  id              UUID PRIMARY KEY,
  review_right_id UUID NOT NULL UNIQUE REFERENCES review_rights(id),   -- one review per right
  assignment_id   UUID NOT NULL REFERENCES assignments(id),
  reviewer_id     UUID NOT NULL REFERENCES users(id),
  subject_id      UUID NOT NULL REFERENCES users(id),
  direction       TEXT NOT NULL,
  overall_score   SMALLINT NOT NULL CHECK (overall_score BETWEEN 1 AND 5),
  comment         TEXT CHECK (char_length(comment) <= 500),
  status          TEXT NOT NULL CHECK (status IN ('SUBMITTED','PUBLISHED','HIDDEN','REMOVED')),
  published_at    TIMESTAMPTZ,
  UNIQUE (assignment_id, reviewer_id)
);
CREATE INDEX ix_reviews_subject_pub ON reviews(subject_id, published_at DESC) WHERE status = 'PUBLISHED';

CREATE TABLE review_scores (
  review_id   UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  dimension   TEXT NOT NULL,                   -- validated against direction (14.10)
  score       SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
  PRIMARY KEY (review_id, dimension)
);

CREATE TABLE review_responses (
  review_id   UUID PRIMARY KEY REFERENCES reviews(id),   -- one response per review (REV-010)
  author_id   UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (char_length(body) <= 300),
  status      TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED','HIDDEN','REMOVED'))
);

CREATE TABLE reputation_aggregates (          -- rebuildable projection (v0.1 §14.2)
  user_id              UUID NOT NULL REFERENCES users(id),
  as_role              TEXT NOT NULL CHECK (as_role IN ('WORKER','DEMAND')),
  published_review_count INTEGER NOT NULL DEFAULT 0,
  average_score        NUMERIC(3,2),           -- display value
  smoothed_score       NUMERIC(3,2) NOT NULL,  -- ranking value (15.8)
  dimension_averages   JSONB NOT NULL DEFAULT '{}',
  completed_assignments INTEGER NOT NULL DEFAULT 0,
  repeat_hire_count    INTEGER NOT NULL DEFAULT 0,
  reliability_flags    INTEGER NOT NULL DEFAULT 0,
  refreshed_at         TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, as_role)
);

CREATE TABLE blocks (
  blocker_id  UUID NOT NULL REFERENCES users(id),
  blocked_id  UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE reports (
  id            UUID PRIMARY KEY,
  reporter_id   UUID NOT NULL REFERENCES users(id),
  target_type   TEXT NOT NULL CHECK (target_type IN ('USER','JOB','ASSIGNMENT','REVIEW','REVIEW_RESPONSE','MEDIA')),
  target_id     UUID NOT NULL,
  category      TEXT NOT NULL CHECK (category IN ('FRAUD','HARASSMENT','UNSAFE_CONDITIONS','FAKE_JOB',
                 'NON_PAYMENT','MISCONDUCT','NO_SHOW','COMPLETION_DISPUTE','DISCRIMINATION',
                 'INAPPROPRIATE_CONTENT','PRIVACY','OTHER')),
  description   TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 1000),
  status        TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ASSIGNED','AWAITING_INFO','RESOLVED','DISMISSED')),
  assigned_to   UUID REFERENCES users(id),
  outcome       TEXT,
  outcome_reason TEXT,
  resolved_at   TIMESTAMPTZ
);
CREATE INDEX ix_reports_queue ON reports(status, category, created_at);
-- report_notes(report_id, author_id, body, created_at): internal only, never in public APIs.
```

#### Platform tables

```sql
CREATE TABLE media_objects (
  id            UUID PRIMARY KEY,
  owner_id      UUID NOT NULL REFERENCES users(id),
  kind          TEXT NOT NULL CHECK (kind IN ('PROFILE_PHOTO','PORTFOLIO','JOB_PHOTO','VOICE_AUDIO')),
  object_key    TEXT NOT NULL UNIQUE,           -- '{kind}/{uuid}' opaque, no user data
  content_type  TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL CHECK (size_bytes > 0),
  state         TEXT NOT NULL CHECK (state IN ('PENDING_UPLOAD','PROCESSING','READY','REJECTED','DELETED')),
  width_px      INTEGER, height_px INTEGER, duration_ms INTEGER,
  delete_after  TIMESTAMPTZ                     -- retention (voice: short)
);

CREATE TABLE voice_extractions (
  id                UUID PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(id),
  audio_media_id    UUID REFERENCES media_objects(id),   -- NULL after audio deletion
  language_hint     TEXT NOT NULL DEFAULT 'hi',
  status            TEXT NOT NULL CHECK (status IN ('PENDING','TRANSCRIBING','EXTRACTING',
                                                    'SUCCEEDED','FAILED','ABANDONED')),
  proposed_fields   JSONB,                       -- schema in 18.10; no transcript stored by default
  field_confidence  JSONB,
  stt_model         TEXT, extractor_version TEXT,
  failure_code      TEXT,
  confirmed_at      TIMESTAMPTZ
);

CREATE TABLE notifications (
  id            UUID PRIMARY KEY,
  recipient_id  UUID NOT NULL REFERENCES users(id),
  template      TEXT NOT NULL,                  -- 'assignment.selected'
  data          JSONB NOT NULL,                 -- IDs and safe display values only
  link_path     TEXT NOT NULL,                  -- '/worker/assignments/…'
  read_at       TIMESTAMPTZ,
  dedupe_key    TEXT,
  UNIQUE (recipient_id, dedupe_key)
);
CREATE INDEX ix_notifications_inbox ON notifications(recipient_id, created_at DESC);
CREATE INDEX ix_notifications_unread ON notifications(recipient_id) WHERE read_at IS NULL;

CREATE TABLE consent_records (                -- append-only
  id             UUID PRIMARY KEY,
  user_id        UUID NOT NULL REFERENCES users(id),
  purpose        TEXT NOT NULL,                 -- codes in 20.9
  notice_version TEXT NOT NULL,                 -- 'voice-v1'
  action         TEXT NOT NULL CHECK (action IN ('GRANT','WITHDRAW')),
  context        TEXT,                          -- 'onboarding.voice_step'
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_consent_latest ON consent_records(user_id, purpose, created_at DESC);

CREATE TABLE privacy_requests (
  id           UUID PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id),
  kind         TEXT NOT NULL CHECK (kind IN ('ACCESS_EXPORT','CORRECTION','DELETION')),
  status       TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rejection_reason TEXT
);

CREATE TABLE audit_logs (                     -- append-only; no UPDATE/DELETE grants (19.9)
  id              UUID PRIMARY KEY,
  actor_id        UUID,                         -- NULL = system
  actor_role      TEXT,
  action          TEXT NOT NULL,                -- 'review.hide', 'user.suspend', 'admin_role.grant'
  target_type     TEXT NOT NULL,
  target_id       UUID,
  reason          TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',  -- safe fields only
  correlation_id  TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_actor ON audit_logs(actor_id, created_at DESC);
CREATE INDEX ix_audit_target ON audit_logs(target_type, target_id, created_at DESC);
CREATE INDEX ix_audit_action ON audit_logs(action, created_at DESC);

CREATE TABLE match_configs (
  version        TEXT PRIMARY KEY,              -- 'mc-2026-12-v1'
  config         JSONB NOT NULL,                -- weights, normalisation, prior (15.13)
  activated_at   TIMESTAMPTZ,
  notes          TEXT
);
-- Exactly one active config: the service activates a new version and clears
-- activated_at on the previous one in a single transaction (audited, 19.9).

CREATE TABLE match_events (
  id              UUID PRIMARY KEY,
  context         TEXT NOT NULL CHECK (context IN ('WORKER_SEARCH','JOB_FEED','DISPATCH','PREVIEW','APPLICATION')),
  requester_id    UUID,
  position_id     UUID,
  config_version  TEXT NOT NULL REFERENCES match_configs(version),
  filters         JSONB NOT NULL,               -- trade, radius band, availability; no coordinates
  results         JSONB NOT NULL,               -- [{worker_id, rank, score, components{S,D,A,E,R,W}, distance_band}]
  result_count    INTEGER NOT NULL,
  latency_ms      INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE product_events (
  id            UUID PRIMARY KEY,
  name          TEXT NOT NULL,                  -- taxonomy in spec §16.4
  actor_pseudonym TEXT,                         -- HMAC(user_id) with analytics pepper
  properties    JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE background_jobs (                -- 10.8
  id             UUID PRIMARY KEY,
  queue          TEXT NOT NULL DEFAULT 'default' CHECK (queue IN ('default','voice')),
  job_type       TEXT NOT NULL,
  payload        JSONB NOT NULL,
  status         TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','RETRY','SUCCEEDED','DEAD')),
  priority       SMALLINT NOT NULL DEFAULT 0,
  attempts       SMALLINT NOT NULL DEFAULT 0,
  max_attempts   SMALLINT NOT NULL DEFAULT 5,
  run_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_by      TEXT, locked_until TIMESTAMPTZ,
  dedupe_key     TEXT,
  last_error_code TEXT,
  correlation_id TEXT,
  started_at     TIMESTAMPTZ, finished_at TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_jobs_claim ON background_jobs(queue, priority DESC, run_at) WHERE status IN ('PENDING','RETRY');
CREATE UNIQUE INDEX uq_jobs_dedupe ON background_jobs(job_type, dedupe_key)
  WHERE dedupe_key IS NOT NULL AND status IN ('PENDING','RETRY','RUNNING');

CREATE TABLE idempotency_records (
  user_id        UUID NOT NULL,
  key            TEXT NOT NULL,                 -- client UUID
  operation      TEXT NOT NULL,                 -- 'applications.create'
  request_hash   BYTEA NOT NULL,                -- SHA-256 of canonical body + path params
  response_status SMALLINT,
  response_body  JSONB,
  expires_at     TIMESTAMPTZ NOT NULL,          -- created_at + 24 h
  PRIMARY KEY (user_id, key)
);

CREATE TABLE rate_limit_counters (            -- 19.11
  bucket_key    TEXT NOT NULL,                  -- 'otp_request:phone:<hash>'
  window_start  TIMESTAMPTZ NOT NULL,
  count         INTEGER NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE TABLE api_request_stats (              -- feeds /admin/system (24.11)
  minute        TIMESTAMPTZ NOT NULL,
  route_class   TEXT NOT NULL,                  -- 'search','hiring.command','auth', ...
  status_class  TEXT NOT NULL,                  -- '2xx','4xx','5xx'
  count         INTEGER NOT NULL,
  latency_buckets INTEGER[] NOT NULL,           -- histogram counts for <50,<100,<250,<500,<1000,<2500,>=2500 ms
  PRIMARY KEY (minute, route_class, status_class)
);
```

Table order above is grouped by module for reading. In the migrations, create `media_objects` before `worker_profiles`, and `assignments` before `portfolio_items`, or add those foreign keys in a later step.

### 14.10 Review dimensions by direction **[Assumption A-03]**

Validated in `reviews/domain.py`. The report's dimensions are used, plus an overall score (REV-002, REV-003).

| Direction | Dimension codes | Label (en) |
|---|---|---|
| `DEMAND_REVIEWS_WORKER` | `quality`, `punctuality`, `behaviour` | Work quality, Punctuality, Behaviour |
| `WORKER_REVIEWS_DEMAND` | `paid_on_time`, `fair_treatment`, `workplace_safety` | Paid on time (as experienced), Fair treatment, Safe workplace |

`paid_on_time` is shown with the note "Based on the worker's experience. Workly does not handle payments" (spec §10.4).

### 14.11 Database roles and grants

| Role | Used by | Grants |
|---|---|---|
| `workly_owner` | Alembic migrations only | Owns schema; DDL |
| `workly_app` | API and worker | `SELECT, INSERT, UPDATE, DELETE` on business tables; **only `INSERT, SELECT`** on `audit_logs`, `assignment_events`, `consent_records` (append-only enforcement) |
| `workly_readonly` | Optional analyst/BI tool | `SELECT` on `daily_metrics` and aggregate views only |
| `workly_backup` | `pg_dump` in backup script | Read access sufficient for `pg_dump` |

### 14.12 Retention jobs (implements v0.1 §14.7 and spec §13.8)

| Data | Retention | Job (17.9) | Method |
|---|---|---|---|
| `otp_challenges` | 24 h after expiry/consumption | `identity.purge_otp` (hourly) | `DELETE` |
| Raw voice audio | Deleted right after successful transcription; 24 h max on failure | `voice.delete_audio` (enqueued per extraction) + `media.purge_expired` (hourly sweep) | Delete MinIO object then mark `media_objects.state='DELETED'` |
| `voice_extractions.proposed_fields` | 30 days after confirmation or abandonment | `voice.purge_old` (daily) | Set to `NULL` |
| `auth_sessions` | 30 days after revocation/expiry | `identity.purge_sessions` (daily) | `DELETE` |
| `idempotency_records` | 24 h | `core.purge_idempotency` (hourly) | `DELETE` |
| `rate_limit_counters` | 2 h | `core.purge_ratelimits` (hourly) | `DELETE` |
| `api_request_stats` | 30 days | `analytics.purge_request_stats` (daily) | `DELETE` |
| `match_events` | 180 days | `matching.purge_events` (daily) | `DELETE` |
| `product_events` | 180 days raw; daily aggregates kept | `analytics.rollup_daily` + purge (daily) | Aggregate then `DELETE` |
| `audit_logs` | 1 year | `audit.purge_expired` (monthly) | `DELETE` older than 1 year (migration-owner role) |
| `background_jobs` | 7 days succeeded / 30 days dead | `jobs.purge_finished` (daily) | `DELETE` |
| Deleted account PII | After 14-day grace | `privacy.execute_deletion` (per request) | Anonymise (13.12) |

### 14.13 Seed and demo data

- `seeds/catalog.py` (all environments): 6 trades with Hindi labels and synonyms (e.g. mason: "mistri", "raj mistri"); about 30 skills; localities for Gurugram sectors and Rohtak areas with centroids.
- `seeds/demo.py` (local, CI, staging/demo only; refuses to run when `ENV=production`): reproduces the prototype's 28 workers in six trades, including the four plumbers from report Table 5.1 (Rakesh, Suresh, Amit, Vikas) with values that reproduce those scores; 5 demand users (household, contractor, employer); one admin per role; sample jobs of each demand type; completed assignments with reviews so reputation is non-trivial. All rows `is_demo = true`.
- Demo phone numbers use the reserved test range `+91 99999 000xx`, and `MockOtpSender` accepts them only when `ENV != production`.
- Seeds are idempotent (upsert by natural key) and separate from migrations (v0.1 §14.8).

---

## 15. Search, Geospatial, and Matching Architecture

### 15.1 Query pipeline

```mermaid
flowchart LR
    Q[Search request] --> V[Validate requester and filters]
    V --> L[Resolve locality and protected coordinates]
    L --> R[PostGIS candidate retrieval]
    R --> F[Hard eligibility filters]
    F --> S[Weighted component scoring]
    S --> E[Explanation projection]
    E --> P[Pagination and response]
    S --> M[Minimal match telemetry]
```

### 15.2 Candidate retrieval

Candidate retrieval should reduce the search space before scoring:

- Active/published/non-suspended profile.
- Required trade or approved equivalent.
- Geographic intersection with job/worker service area.
- Fresh available-now state for instant work.
- Exclusion of blocks and ineligible accounts.
- Open position and valid job status.

Spatial indexes support distance filtering. Trade/status/date indexes support the remaining predicates. Actual query plans determine final index combinations.

### 15.3 Location model

- Store worker base location separately from public locality text.
- Store service radius explicitly.
- Store job protected coordinates separately from public approximate locality.
- Use geography-aware distance calculation suitable for the expected local scale.
- Manual locality selection produces the same canonical location representation as device location.
- Do not store continuous movement history for the MVP.

### 15.4 Scoring location

PostGIS retrieves candidates; application code calculates component scores because:

- Weight rules are easier to test in isolation.
- Explanations are easier to generate consistently.
- Weight versions can change without rewriting SQL functions.
- Component values remain inspectable.

If profiling later shows excessive data transfer, candidate pre-ranking or a controlled projection can move closer to the database without changing the external contract.

### 15.5 Baseline score

`MatchScore = 0.30S + 0.25D + 0.15A + 0.15E + 0.10R + 0.05W`

Where each component is normalized to 0–100. Hard ineligibility is not represented as a low score; ineligible candidates are excluded.

### 15.6 Match configuration

A match configuration record or release artifact should identify:

- Configuration/version.
- Weights and normalization parameters.
- Reputation prior/confidence settings.
- Demand-type applicability.
- Activation time.
- Evaluation notes.

Every stored match telemetry record references the version used.

### 15.7 Search response correctness

- Do not leak exact coordinates in distance responses.
- Do not expose blocked/suspended users through alternate sort/filter paths.
- Do not return stale available-now state from a long-lived cache.
- Use deterministic tie-breakers for stable pagination.
- Show review count with rating.
- Keep explanation reasons truthful and component-derived.

### 15.8 Component formulas (match configuration `mc-2026-12-v1`)

The report (§4.3, Table 4.1) defines each sub-score on a 0–1 scale. This document's 15.5 uses 0–100. They are the same thing: component value on 0–1 × 100. Final score = `Σ weightᵢ × componentᵢ × 100`, computed from unrounded components and rounded to one decimal only for display.

| Component | Weight | Formula (0–1) | Inputs | Notes |
|---|---:|---|---|---|
| **S** Skill | 0.30 | `trade_factor × skill_share`, where `skill_share` = (number of required skills the worker has) ÷ (number of required skills) (1.0 if the position lists no specific skills); `trade_factor = 1.0` if the position trade is the worker's primary trade, `0.8` if secondary **[A-18]** | `job_positions.required_skills`, `worker_skills`, `worker_trades.is_primary` | Trade itself is a hard filter; S ranks within the trade |
| **D** Distance | 0.25 | `max(0, 1 − d / R)` | `d` = `ST_Distance(worker.base_location, job.location)` in km; `R` = request search radius (job `search_radius_km`, default 10 km) | Workers with `d > R` or `d > worker.service_radius_km` are excluded before scoring |
| **A** Availability | 0.15 | Instant: available now = 1.0, available soon = 0.6, busy = excluded. Scheduled work: `1 − overlap_fraction` of the job's date range with the worker's `UNAVAILABLE` ranges | `worker_availability`, `worker_unavailable_ranges` | "Available soon" = today's weekly-schedule window starts within the next 2 hours **[A-19]** |
| **E** Experience | 0.15 | `min(years_in_trade / 15, 1)` | `worker_trades.experience_years` for the position's trade | `min_experience_years` on the position is a hard filter when > 0 |
| **R** Reputation | 0.10 | `smoothed / 5`, with `smoothed = (m × prior + n × average) / (m + n)`, `m = 5`, `prior = 4.0` **[A-02]** | `reputation_aggregates` (worker role) | New workers get 4.0 / 5 = 0.8, never 0 (SRCH-009) |
| **W** Wage | 0.05 | If expected ≤ offered: 1.0. Else `max(0, 1 − p)` with `p = (expected − offered) / offered`; if the worker marked their wage negotiable, use `p / 2` **[A-26]** | Worker's expectation in the same unit as `pay_unit`; position `pay_paise` | If the worker has no expectation in that unit, W = 0.5 (neutral) |

Hard filters (applied in SQL, 15.9): profile `PUBLISHED`; user `ACTIVE`; worker has the position's trade; within both radii; not blocked in either direction; not the job owner; meets `min_experience_years`; for Instant, available now or available soon; no live assignment that overlaps the job's time; position still open.

### 15.9 Candidate retrieval query

One read-only statement returns the eligible candidates and the raw inputs for scoring. Scoring happens in Python (v0.1 §15.4).

```sql
-- :job_point geography, :radius_m, :trade, :position_id, :requester_id, :now, :min_exp
SELECT wp.id                       AS worker_id,
       wp.user_id,
       wp.display_name,
       ST_Distance(wp.base_location, :job_point) / 1000.0 AS distance_km,
       wt.is_primary,
       wt.experience_years,
       wt.expected_daily_paise,
       wt.expected_monthly_paise,
       wt.wage_negotiable,
       (wa.available_now_until > :now)                  AS available_now,
       wa.weekly_schedule,
       COALESCE(ra.smoothed_score, 4.0)                 AS smoothed_score,
       COALESCE(ra.published_review_count, 0)           AS review_count,
       ARRAY(SELECT ws.skill_code FROM worker_skills ws WHERE ws.worker_id = wp.id) AS skills
FROM   worker_profiles wp
JOIN   users u               ON u.id = wp.user_id AND u.status = 'ACTIVE'
JOIN   worker_trades wt      ON wt.worker_id = wp.id AND wt.trade_code = :trade
LEFT JOIN worker_availability wa ON wa.worker_id = wp.id
LEFT JOIN reputation_aggregates ra ON ra.user_id = wp.user_id AND ra.as_role = 'WORKER'
WHERE  wp.publication_state = 'PUBLISHED'
  AND  ST_DWithin(wp.base_location, :job_point, LEAST(:radius_m, wp.service_radius_km * 1000))
  AND  wt.experience_years >= :min_exp
  AND  wp.user_id <> :requester_id
  AND  NOT EXISTS (SELECT 1 FROM blocks b
                   WHERE (b.blocker_id = :requester_id AND b.blocked_id = wp.user_id)
                      OR (b.blocker_id = wp.user_id AND b.blocked_id = :requester_id))
  AND  NOT EXISTS (SELECT 1 FROM assignments a
                   WHERE a.position_id = :position_id AND a.worker_user_id = wp.user_id
                     AND a.status <> 'CANCELLED')
ORDER  BY distance_km
LIMIT  500;   -- bounded candidate set (v0.1 §21.3); scoring then sorts and paginates
```

- `ST_DWithin` on `geography` uses the GiST index `ix_worker_base_loc` and computes great-circle distance in metres (report reference [11], [12]).
- The Instant availability filter (`available_now OR available_soon`) is applied in Python after the query because "available soon" depends on the weekly-schedule JSON. At pilot scale (≤ 500 rows) this costs well under a millisecond per row.
- For worker search without a job (`GET /workers/search`), `:job_point` is the requester's chosen locality centroid or device point, and the requested trade/radius come from query parameters.

### 15.10 Worked example and regression test (report Table 5.1)

Request: Instant, plumber, required skills `pipe_repair` + `leak_fixing`, Sector 14 Gurugram, radius 10 km, budget ₹800/day.

| Worker | Inputs (seeded) | S | D | A | E | R | W | Score |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Rakesh | both skills, primary; 1.4 km; available now; 8 yrs; smoothed 4.75; expects ₹750 | 30.0 | 21.5 | 15.0 | 8.0 | 9.5 | 5.0 | **89.0** |
| Suresh | both skills, primary; ≈2.1 km; available now; 5 yrs; smoothed ≈4.49; expects ₹800 | 30.0 | 19.8 | 15.0 | 5.0 | 9.0 | 5.0 | **83.7** |
| Amit | both skills, primary; 3.2 km; available soon; 12 yrs; smoothed 4.85; expects ₹896, not negotiable | 30.0 | 17.0 | 9.0 | 12.0 | 9.7 | 4.4 | **82.1** |
| Vikas | neither skill; 0.8 km; available now; 3 yrs; 2 reviews averaging 5.0 → smoothed 4.29; expects ₹700 | 0.0 | 23.0 | 15.0 | 3.0 | 8.6 | 5.0 | **54.6** |

`apps/api/app/modules/matching/tests/test_report_table_5_1.py` asserts the rank order Rakesh > Suresh > Amit > Vikas and each score within ±0.1 of the report (component display values are rounded, so the sum of displayed components can differ from the score by 0.1). It also asserts that a keyword search sorted by raw rating would put Vikas first, which is the comparison the report draws.

### 15.11 Explanation rules

Up to four reasons are returned, ordered by each component's weighted contribution. Reasons are message codes; the client translates them (12.13).

| Condition | Reason code | English text |
|---|---|---|
| S = 1.0 and primary trade | `SKILL_PRIMARY_FULL` | "{trade} is their main trade and they have all required skills" |
| 0 < S < 1 | `SKILL_PARTIAL` | "Has {k} of {n} required skills" |
| S = 0 | `SKILL_NONE` | "Does not list the required skills" (shown so ranking is honest) |
| Always | `DISTANCE` | "{distance} away" (rounded per 20.4) |
| A = 1.0 (Instant) | `AVAILABLE_NOW` | "Available now" |
| A = 0.6 | `AVAILABLE_SOON` | "Available within 2 hours" |
| Always | `EXPERIENCE` | "{years} years as a {trade}" |
| n ≥ 1 | `RATING` | "Rated {average} from {n} reviews" |
| n = 0 | `NEW_ON_WORKLY` | "New on Workly. No reviews yet" |
| W = 1.0 | `WAGE_WITHIN_BUDGET` | "Expected wage is within your budget" |
| W < 1.0 | `WAGE_ABOVE_BUDGET` | "Expects ₹{diff} more per {unit} (negotiable)" / "(fixed)" |

The numeric score and a six-segment bar are shown on the search card (12.10), matching the prototype's "score breakdown" (report Figure 5.1). If usability testing shows the number implies false precision, hide the number and keep the bar (spec §9.6).

### 15.12 Job feed for workers (reverse direction)

`GET /jobs` for a worker ranks open positions with the same six components seen from the worker's side, using match context `JOB_FEED`:

| Component | Worker-side formula |
|---|---|
| S | 1.0 if the position trade is the worker's primary trade, 0.8 if secondary; × skill share |
| D | `1 − d / worker.service_radius_km` |
| A | Instant positions shown only while the worker is available now/soon (1.0 / 0.6); scheduled work as in 15.8 |
| E | 1.0 if `experience_years ≥ min_experience_years` (otherwise excluded) |
| R | The **job owner's** smoothed reputation as a hirer (two-sided trust, report §1.6) |
| W | 1.0 if offered ≥ worker's expectation; otherwise `max(0, 1 − (expected − offered)/expected)` |

Filters: demand type, trade, distance, start time window, duration, minimum pay (SRCH-005).

### 15.13 Default match configuration document

Stored in `match_configs.config` and loaded at startup. Changing it means inserting a new version and activating it (audited).

```json
{
  "version": "mc-2026-12-v1",
  "weights": { "skill": 0.30, "distance": 0.25, "availability": 0.15,
               "experience": 0.15, "reputation": 0.10, "wage": 0.05 },
  "skill": { "secondary_trade_factor": 0.8 },
  "availability": { "now": 1.0, "soon": 0.6, "soon_window_minutes": 120 },
  "experience": { "cap_years": 15 },
  "reputation": { "prior": 4.0, "confidence_m": 5 },
  "wage": { "negotiable_penalty_factor": 0.5, "unknown_expectation_score": 0.5 },
  "candidate_limit": 500,
  "instant_dispatch": { "batch_size": 5, "response_window_minutes": 10,
                        "radius_widen_factor": 1.5, "max_widenings": 1 },
  "new_worker_exposure": { "enabled": false, "slot_position": 5, "max_reviews": 4 },
  "tie_breakers": ["score_desc", "distance_asc", "worker_id_asc"]
}
```

`new_worker_exposure` (spec §9.7) is off by default because the 4.0 prior already prevents a zero score; it can be switched on for the evaluation phase to guarantee one new worker in the top five when one is eligible.

### 15.14 Pagination of ranked results

Ranked results are not a simple `ORDER BY` on a column, so the cursor encodes `(score, distance_km, worker_id)` of the last item and the `match_event_id`. The next page re-runs retrieval with the same config version and returns items strictly after that tuple. If the candidate set changed between pages (someone went offline), a card may disappear but no card appears twice (SRCH-012).

---

## 16. API Architecture

### 16.1 API style

- `/api/v1` REST resources and explicit workflow actions.
- JSON contracts with strict server validation.
- Cursor pagination for unbounded feeds.
- Correlation ID on every response.
- Stable machine-readable errors.
- Idempotency for retry-sensitive commands.
- Optimistic concurrency for editable resources.
- Dedicated response models for public, owner, participant, and admin views.

### 16.2 Command versus query behavior

**Queries** must be side-effect free apart from safe telemetry. Examples: worker search, job detail, own assignments, admin metrics.

**Commands** validate state and authorization and may produce domain events. Examples: publish job, select applicant, confirm assignment, submit review, suspend account.

Retry behavior differs:

- Safe idempotent queries may retry within limits.
- Commands retry only with idempotency support.
- Browser timeout does not imply the command failed; the client should query the resulting resource or reuse the idempotency key.

### 16.3 Error taxonomy

| Category | HTTP | Client expectation |
|---|---:|---|
| Malformed JSON/schema | 400 | Correct request shape |
| Unauthenticated | 401 | Refresh or sign in |
| Forbidden | 403 | Do not retry unchanged |
| Not found/hidden | 404 | Resource unavailable or not revealable |
| State/version conflict | 409 | Refresh state and re-evaluate |
| Semantic validation | 422 | Correct identified fields |
| Rate limited | 429 | Honor retry guidance |
| Unexpected server failure | 500 | Safe retry only with idempotency; use correlation ID for support |
| Dependency unavailable | 503 | Retry later or use documented fallback |

### 16.4 API security controls

- Object-level authorization on every `{id}` access.
- Strict content types and body-size limits.
- No client-supplied reviewer, subject, owner, role, or verification reviewer fields.
- No mass assignment of arbitrary model attributes.
- Field-level visibility in response serializers.
- Rate limits on OTP, search, voice, posting, contact reveal, and exports.
- CSRF protection for cookie-authenticated mutations where applicable.
- Restricted CORS and secure cookie policy.

### 16.5 Versioning policy

- Additive optional response fields may be introduced within a version after client compatibility checks.
- Removing fields, changing meaning, or tightening request requirements needs a controlled version/migration.
- Domain status additions require client resilience to unknown display states.
- Internal module interfaces and event schemas require the same compatibility discipline as public APIs.

### 16.6 HTTP conventions

| Concern | Convention |
|---|---|
| Base URL | `https://<host>/api/v1` (same origin as the web app, v0.1 §10.3) |
| Auth header | `Authorization: Bearer <access JWT>` on every authenticated call |
| Refresh | `POST /auth/refresh` uses the `workly_rt` HttpOnly cookie plus `X-CSRF-Token` header equal to the `workly_csrf` cookie (double-submit, 19.10) |
| Idempotency | `Idempotency-Key: <uuid>` required on endpoints marked **I** in Appendix C; stored 24 h per user |
| Optimistic concurrency | Editable resources return `version`; `PATCH` and state-changing commands on them take `"expected_version"` in the body. Mismatch → `409 STALE_VERSION` |
| Correlation | Response header `X-Correlation-ID` on every response; also inside every error body |
| Language | `Accept-Language: hi` or `en` for server-generated text (notification previews). Error messages stay English; clients translate by `code` |
| Time | UTC ISO 8601 with `Z` (`2026-12-07T03:30:00Z`); the client shows IST |
| Money | `{"amount_paise": 90000, "currency": "INR", "unit": "DAY"}`; display formatting is a client concern **[A-11]** |
| IDs | UUID strings |
| Nulls | Omitted fields mean "not visible to you"; `null` means "visible but empty". Clients must not infer existence from omission |
| Pagination | `?limit=20&cursor=<opaque>`; response `{"items": [...], "next_cursor": "..." or null}`; `limit` max 50 |
| Filtering | Query parameters with explicit names (`trade=plumber&radius_km=10&availability=NOW`); unknown parameters → `400` |
| Rate-limit headers | `RateLimit-Remaining`, and `Retry-After` (seconds) on `429` |
| Caching | `Cache-Control: no-store` on all authenticated responses; catalogue endpoints `public, max-age=300` |

### 16.7 Representative request/response pairs

**Request an OTP**

```http
POST /api/v1/auth/otp/request
Content-Type: application/json

{ "phone": "+919999900001", "purpose": "SIGN_IN" }
```

```http
202 Accepted
{ "challenge_id": "0193a8f2-…", "expires_in_seconds": 300, "resend_after_seconds": 30,
  "dev_code": "482913" }      // present only when OTP_MOCK_ECHO=true (local/demo), see 18.11
```

The response is identical whether or not the number is registered (anti-enumeration, v0.1 §19.6).

**Verify the OTP**

```http
POST /api/v1/auth/otp/verify
{ "challenge_id": "0193a8f2-…", "code": "482913" }
```

```http
200 OK
Set-Cookie: workly_rt=<sid>.<secret>; HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth; Max-Age=2592000
Set-Cookie: workly_csrf=<random>; Secure; SameSite=Lax; Path=/; Max-Age=2592000
{ "access_token": "eyJ…", "expires_in": 900,
  "user": { "id": "…", "display_name": null, "locale": "hi",
            "capabilities": [], "is_new": true } }
```

**Apply to a position**

```http
POST /api/v1/positions/7d1e…/applications
Authorization: Bearer eyJ…
Idempotency-Key: 5f0b6a8e-4c39-4b9e-9a77-3e0d5a1c2f10
{ "message": "Main kal subah 9 baje aa sakta hoon." }
```

```http
201 Created
{ "id": "…", "status": "SUBMITTED", "version": 1, "position_id": "7d1e…",
  "match": { "score": 84.2, "reasons": ["SKILL_PRIMARY_FULL", "DISTANCE", "EXPERIENCE"] },
  "allowed_actions": ["WITHDRAW"] }
```

**Select an applicant (the final opening is gone)**

```http
POST /api/v1/applications/a91c…/select
Idempotency-Key: …
{ "expected_version": 2 }
```

```http
409 Conflict
{ "error": { "code": "POSITION_ALREADY_FILLED",
             "message": "This position has no remaining openings.",
             "fields": {}, "correlation_id": "01JZK3N7J3K7N6W8R4M8F4Q2E7" } }
```

**Assignment detail (participant view)**

```json
{
  "id": "9df3…",
  "status": "CONFIRMED",
  "version": 4,
  "demand_type": "INSTANT",
  "job": { "id": "…", "title": "Pipe burst in kitchen", "locality": "Sector 14, Gurugram" },
  "terms": { "revision_id": "…", "pay": { "amount_paise": 80000, "currency": "INR", "unit": "DAY" },
             "arrive_within_min": 60 },
  "counterparty": { "user_id": "…", "display_name": "Neha S.", "rating": { "average": 4.6, "count": 9 } },
  "address_line": "H.No. 221, Sector 14",           // participant-only, CONFIRMED and later
  "allowed_actions": ["START", "CANCEL", "VIEW_CONTACT", "REPORT"],
  "timeline": [ { "status": "CONFIRMED", "at": "2026-12-07T03:41:10Z", "actor": "WORKER" } ]
}
```

**Contact action** (`GET /assignments/{id}/contact`) returns `{ "tel_uri": "tel:+91…", "whatsapp_url": "https://wa.me/91…?text=…" }` only for participants in `CONFIRMED`, `IN_PROGRESS` or `COMPLETION_PENDING`. Each call writes an audit row (`contact.reveal`) and is rate-limited (19.11).

### 16.8 Stable error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | Body is not valid JSON or does not match the schema shape; unknown fields |
| 401 | `AUTH_REQUIRED` | No token |
| 401 | `AUTH_EXPIRED` | Access token expired (client should refresh) |
| 401 | `SESSION_EXPIRED` / `SESSION_REVOKED` | Refresh failed (sign in again) |
| 401 | `OTP_INVALID` | Wrong or expired code (same code for both, no detail) |
| 403 | `FORBIDDEN` | Lacks capability/permission |
| 403 | `ACCOUNT_SUSPENDED` | Account suspended |
| 403 | `RECENT_AUTH_REQUIRED` | Sensitive action needs fresh OTP |
| 403 | `CONSENT_REQUIRED` | Required consent missing (`fields.purpose` says which) |
| 403 | `USER_BLOCKED` | A block exists between the parties |
| 404 | `NOT_FOUND` (+ resource-specific, e.g. `JOB_NOT_FOUND`) | Missing, or exists but not visible to the caller |
| 409 | `STALE_VERSION` | `expected_version` mismatch |
| 409 | `INVALID_STATE_TRANSITION` | Transition not allowed from current state |
| 409 | `POSITION_ALREADY_FILLED` | No opening left |
| 409 | `OFFER_NO_LONGER_VALID` | Offer expired, cancelled or position filled |
| 409 | `ALREADY_APPLIED` | Active application exists |
| 409 | `REVIEW_ALREADY_SUBMITTED` | One review per participant |
| 409 | `REVIEW_WINDOW_CLOSED` | After 7 days |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Same key, different request |
| 409 | `ACTIVE_ASSIGNMENTS` | Deletion/deactivation blocked by active work |
| 413 | `PAYLOAD_TOO_LARGE` | Body/upload over limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Upload content type not allowed |
| 422 | `VALIDATION_FAILED` | Semantic field errors; `fields` maps field → error code (e.g. `{"positions[0].openings": "MUST_BE_1_FOR_INSTANT"}`) |
| 422 | `PROFILE_INCOMPLETE` | Publish attempted with missing fields; `fields` lists them (PROF-003) |
| 429 | `RATE_LIMITED` | Limit exceeded; `Retry-After` set |
| 500 | `INTERNAL_ERROR` | Unexpected failure |
| 503 | `DEPENDENCY_UNAVAILABLE` | e.g. OTP provider down; `fields.dependency` = `otp` / `storage` |

### 16.9 OpenAPI as the contract

- FastAPI generates `/api/v1/openapi.json`; Swagger UI at `/api/v1/docs` is enabled in local, CI and staging, disabled in production.
- CI exports the schema to `docs/api/openapi.json` and fails if the committed copy differs (forces contract changes to be reviewed).
- The frontend regenerates `schema.d.ts` from it (12.6), so a breaking change fails the frontend type check.
- A Postman collection is generated from the same file for demos and manual testing (report Table 2.2).
- Every route declares its error responses so the generated docs list them (11.13).

The full endpoint catalogue with auth, idempotency and rate-limit columns is in [Appendix C](#appendix-c-endpoint-catalogue).

---

## 17. Asynchronous Processing and Domain Events

### 17.1 Why asynchronous processing exists

Use asynchronous execution for work that:

- Depends on a slow or unreliable provider.
- Can be retried independently.
- Does not determine the immediate transactional result.
- May be resource intensive.
- Should not multiply user-request latency.

Examples: voice extraction, media scanning/transformation, notification delivery, expiry sweeps, reputation projections, and analytics aggregation.

Do not make final-opening selection asynchronous; the user requires an immediate authoritative result.

### 17.2 Transactional outbox flow

1. Application transaction writes business state and an outbox row.
2. Transaction commits.
3. A publisher/worker claims unpublished outbox rows.
4. Handler performs the side effect or creates a specific background job.
5. Publication/handling state is recorded.
6. Transient failures retry with backoff.
7. Terminal failures enter a visible dead-letter/failure state.
8. Every handler tolerates duplicate delivery.

### 17.3 Background-job fields

A persisted job requires:

- Job ID and type.
- Resource/correlation reference.
- Payload with minimized data.
- Status and attempt count.
- Next eligible run time.
- Claimed-by/lease information if needed.
- Last safe error classification.
- Created, started, completed, and failed timestamps.
- Idempotency/deduplication key where applicable.

### 17.4 Retry policy

| Failure | Retry? | Example response |
|---|---|---|
| Provider timeout | Yes, bounded | Exponential backoff with jitter |
| Provider rate limit | Yes | Honor provider retry guidance |
| Malformed provider output | Limited/no | Mark failed; preserve manual fallback |
| Validation/authorization failure | No | Terminal safe error |
| Database transient deadlock | Yes, bounded | Retry whole transaction |
| Worker crash after side effect | Handler must be idempotent | Reprocess without duplicate business result |
| Unsupported job schema | No | Dead-letter and alert |

### 17.5 Scheduling

Scheduled tasks include:

- Expire available-now state.
- Expire instant jobs and offers.
- Release reviews after the blind window.
- Delete raw audio and expired OTP challenges.
- Process deletion/retention jobs.
- Retry outbox/background failures.
- Refresh aggregates where event projection is insufficient.

Scheduling must be idempotent and must not run duplicate effective leaders across instances.

### 17.6 Event contract

An event contains:

- Event ID, name, and schema version.
- Aggregate/resource ID.
- Occurrence timestamp.
- Correlation/causation ID.
- Minimal payload required by consumers.

Consumers must not expect exactly-once transport. Business uniqueness is enforced by constraints and idempotent handlers.

### 17.7 Event and job catalogue

In this implementation a "domain event" is a `background_jobs` row whose handler fans out to consumers. Each row below is one job type. Payloads carry IDs only (spec §12.6).

| Job type (event) | Enqueued by (same transaction as) | Payload | Handler actions | Queue | Max attempts | Dedupe key |
|---|---|---|---|---|---|---|
| `worker.profile_published` | Profile publish | `worker_id` | Refresh reputation aggregate; track analytics | default | 5 | `worker_id` |
| `worker.availability_changed` | Availability update | `worker_id`, `available_now_until` | Schedule `worker.expire_available_now` at `available_now_until` | default | 5 | `worker_id:until` |
| `worker.expire_available_now` | Above | `worker_id`, `expected_until` | Clear availability only if still equal to `expected_until` (idempotent) | default | 5 | `worker_id:until` |
| `job.published` | Job publish | `job_id` | Non-Instant: notify top 20 eligible workers (in-app); Instant: nothing (dispatch handles it) | default | 5 | `job_id:rev` |
| `dispatch.round_timeout` | Dispatch round creation | `round_id` | If round still `ACTIVE`: expire offers, start round 2 or set `FALLBACK` (13.7) | default | 5 | `round_id` |
| `job.expire` | Job publish (run_at = `expires_at`) | `job_id` | If still open: `EXPIRED`, expire applications/offers, notify owner | default | 5 | `job_id` |
| `notifications.send` | Any business change | `recipient_id`, `template`, `data`, `dedupe_key` | Insert `notifications` row (unique on dedupe key) | default | 8 | given |
| `assignment.completed` | Completion | `assignment_id` | Update work-history counts; notify both to review; schedule `reviews.publish_due` at window close | default | 5 | `assignment_id` |
| `reviews.publish_due` | Above / review submission | `assignment_id` | Publish submitted reviews if both submitted or window closed; enqueue `reputation.refresh` | default | 5 | `assignment_id` |
| `reputation.refresh` | Review publish/moderation | `user_id`, `as_role` | Recompute `reputation_aggregates` from source rows (rebuildable) | default | 5 | `user_id:role` |
| `voice.transcribe` | `POST /worker/voice-extractions` | `extraction_id` | STT → extraction → validate → store proposed fields → enqueue `voice.delete_audio` | **voice** | 3 | `extraction_id` |
| `voice.delete_audio` | Above / failure / abandon | `media_id` | Delete MinIO object; mark media `DELETED` | default | 8 | `media_id` |
| `media.process_image` | Upload finalize | `media_id` | Verify type with Pillow, re-encode to WebP/JPEG, strip EXIF, resize to 1280 px max + 320 px thumb; `READY` or `REJECTED` | default | 3 | `media_id` |
| `report.opened` | Report creation | `report_id` | Notify admins with `reports.read` (in-app); if category is `UNSAFE_CONDITIONS`, raise priority | default | 5 | `report_id` |
| `verification.mock_status_changed` | Admin decision | `record_id` | Notify subject; refresh badges cache | default | 5 | `record_id:status` |
| `privacy.execute_deletion` | Deletion request (run_at = grace end) | `request_id` | 13.12 | default | 10 | `request_id` |
| `privacy.export` | Access/export request | `request_id` | Build JSON export of the user's own data; store as private media with 7-day expiry; notify | default | 5 | `request_id` |
| `analytics.track` | Many | `name`, `actor_pseudonym`, `props` | Insert `product_events` | default | 3 | none |

### 17.8 Handler contract (code shape)

```python
@job_handler("assignment.completed", queue="default", max_attempts=5)
async def on_assignment_completed(ctx: JobContext, payload: AssignmentCompleted) -> None:
    """Post-completion side effects (HIRE-012, REV-006).

    Idempotent: counts are recomputed from source rows rather than incremented,
    and notifications use dedupe keys, so a duplicate delivery changes nothing.
    """
    async with ctx.uow as uow:
        a = await hiring_public.get_assignment(uow.session, payload.assignment_id)
        if a.status != "COMPLETED":
            return  # State moved on (e.g. admin reversed); nothing to do.
        await workers_public.recompute_work_history(uow.session, a.worker_user_id)
        for user_id in (a.worker_user_id, a.demand_user_id):
            await notifications_public.enqueue(
                uow.session, user_id, "review.available",
                {"assignment_id": str(a.id)}, dedupe_key=f"review-available:{a.id}:{user_id}",
            )
        await jobsqueue.enqueue(uow.session, "reviews.publish_due",
                                {"assignment_id": str(a.id)},
                                run_at=a.completed_at + REVIEW_WINDOW,
                                dedupe_key=str(a.id))
        await uow.commit()
```

Rules: handlers receive a typed Pydantic payload (unknown schema version → non-retryable `UNSUPPORTED_JOB_SCHEMA`, goes to `DEAD`); they open their own transaction; they never call external providers while holding row locks; they raise `RetryableError` for transient problems and `PermanentError` otherwise.

### 17.9 Scheduled tasks

Run by the advisory-lock leader in the worker (10.7). Each tick only **enqueues** a job with a dedupe key equal to the tick time, so a double tick cannot double-run.

| Task | Interval | What it does |
|---|---|---|
| `hiring.expire_pending_assignments` | 1 min | Cancel `PENDING_CONFIRMATION` past `confirm_by`, release openings (13.8) |
| `hiring.expire_offers` | 1 min | `SENT` offers past `expires_at` → `EXPIRED` |
| `hiring.auto_confirm_completion` | 15 min | `COMPLETION_PENDING` older than 72 h → `COMPLETED` |
| `jobs.expire_jobs` | 5 min | Safety net for `job.expire` jobs |
| `workers.expire_available_now` | 5 min | Safety net: clear `available_now_until < now()` |
| `reviews.publish_due` | 15 min | Safety net for blind-window publication |
| `jobs.reclaim_expired_leases` | 1 min | 10.8 |
| `identity.purge_otp`, `core.purge_idempotency`, `core.purge_ratelimits`, `media.purge_expired` | 1 h | 14.12 |
| `analytics.rollup_daily` | Daily 00:30 IST | Build `daily_metrics` for the admin dashboard |
| `jobs.purge_finished`, `identity.purge_sessions`, `voice.purge_old`, `matching.purge_events`, `analytics.purge_request_stats` | Daily 03:00 IST | 14.12 |
| `audit.purge_expired` | Monthly | 14.12 |

Default available-now duration when a worker switches it on: 4 hours (`AVAILABLE_NOW_DEFAULT_HOURS=4`), renewable from the dashboard (PROF-012).

---

## 18. External Integrations

### 18.1 Adapter pattern

Every external provider sits behind a Workly-owned interface. The interface expresses the business operation, not the provider’s SDK.

Examples:

- `OtpSender.send_challenge(destination, challenge_context)`
- `VoiceExtractor.extract_profile(audio_reference, language_context)`
- `MediaStore.put/get/delete(object_reference)`
- `NotificationChannel.deliver(message_context)`

Domain code must not contain provider-specific response parsing or authentication details.

### 18.2 Provider configuration

Each adapter defines:

- Enabled/disabled state per environment.
- Credentials and secret references.
- Connect/read/total timeouts.
- Retry and rate-limit behavior.
- Region/data-processing configuration where applicable.
- Supported payload limits.
- Health-check strategy.
- Safe error mapping.
- Test/sandbox behavior.

### 18.3 OTP provider

**Use:** registration, sign-in, and sensitive re-authentication.

**Architecture requirements:**

- OTP generation/challenge ownership remains inside Workly unless a managed verification provider deliberately owns the whole flow.
- Provider callback signatures are verified if callbacks exist.
- Delivery success is not authentication success.
- Test bypasses are compile/configuration isolated from production.
- Delivery failures use safe user messages and operational diagnostics.
- Provider outage affects new authentication but not core marketplace data.

### 18.4 Speech and extraction provider

**Use:** convert consented Hindi/Hinglish audio into proposed profile fields.

**Architecture requirements:**

- Asynchronous execution.
- Strict output schema with unknown-field rejection.
- No automatic publication.
- Language and provider/model version metadata.
- Raw-audio lifecycle independent of extracted profile fields.
- Timeout and provider-error mapping.
- Manual onboarding remains available.
- No training/use by provider beyond the approved processing terms.

### 18.5 Media storage

**Use:** portfolio images, job attachments, and short-lived voice objects where required.

**Architecture requirements:**

- Generated opaque object keys.
- Database stores object reference and ownership, not permanent public URLs.
- Upload/download authorization is short lived and scoped.
- Private by default.
- Object deletion linked to retention workflows.
- Size/type/scan state tracked independently.
- No directory listing or predictable user-document paths.

### 18.6 Phone and WhatsApp

These are user-device actions, not trusted Workly integrations:

- Workly may generate a call link or WhatsApp deep link after authorization.
- Workly cannot infer a completed call, agreement, work completion, or payment.
- External communication content is not part of Workly audit history.
- Provider formatting changes must not affect core assignment state.

### 18.7 Integration failure matrix

| Dependency | Failure effect | Required fallback/degradation |
|---|---|---|
| OTP | New sign-in/registration unavailable | Existing valid sessions continue; clear retry state; operational alert |
| Voice provider | Assisted extraction delayed/unavailable | Manual onboarding; failed/pending status; no automatic field invention |
| Media storage | Images/uploads unavailable | Text profile/job flow continues; placeholders and retry |
| Notification side effect | Alert delayed | Assignment/business transaction remains valid; in-app state remains authoritative |
| Analytics sink | Dashboard delay | Core workflows continue; buffered/rebuildable events where appropriate |
| Observability sink | Reduced diagnostics | Core workflow continues with safe local/platform diagnostics; alert through independent path if possible |
| PostgreSQL/PostGIS | Core reads/writes unavailable | Fail safely, no uncommitted local fallback; invoke recovery procedures |

### 18.8 Provider replacement

A provider replacement should require:

- A new adapter implementing the same internal contract.
- Contract tests using normalized success and failure cases.
- Configuration and secret changes only in infrastructure.
- No domain schema changes unless the business capability itself changes.
- Migration plan for in-flight jobs and object references.

### 18.9 Provider choices for the MVP

| Adapter interface | MVP implementation | Later / alternative | Selected by |
|---|---|---|---|
| `OtpSender` | `MockOtpSender`: logs `OTP for +91…01: 482913` at INFO in local/demo only, optionally echoes `dev_code` in the API response **[A-05]** | MSG91 or Twilio Verify adapter (India DLT template registration needed for SMS) | `OTP_PROVIDER` |
| `Transcriber` | `FasterWhisperTranscriber` (model `small`, `compute_type=int8`, `language="hi"`, `vad_filter=True`) **[A-04]** | Hosted STT API adapter | `STT_PROVIDER` |
| `VoiceExtractor` | `RuleBasedExtractor` (default) | `LlmExtractor` (any chat-completion LLM with JSON output; vendor chosen by the team) | `VOICE_EXTRACTOR` |
| `MediaStore` | `MinioMediaStore` (S3 API) **[A-07]** | Any S3-compatible bucket (AWS S3, Cloudflare R2); `LocalFsMediaStore` for unit tests | `MEDIA_STORE` |
| `NotificationChannel` | `InAppChannel` (writes `notifications` rows) | Web push, SMS, WhatsApp Business (out of scope, report §1.4) | fixed |
| Maps tiles | OpenStreetMap standard tiles (client-side) | Hosted tile provider for real traffic | `NEXT_PUBLIC_TILE_URL` |
| Geocoding | None: locality picker uses the seeded `localities` table | Nominatim/hosted geocoder | n/a |

### 18.10 Voice-to-profile pipeline in detail

```mermaid
flowchart LR
    R[Browser MediaRecorder<br/>webm/opus ≤ 90 s] -->|presigned PUT| S[(MinIO voice/ key)]
    R -->|POST /worker/voice-extractions| API
    API -->|job voice.transcribe| W[Worker voice queue]
    W --> T[faster-whisper<br/>language=hi]
    T --> N[Normalise text<br/>Hindi numerals, Hinglish number words]
    N --> X{Extractor}
    X -->|rules| RB[Regex + catalogue synonyms]
    X -->|llm| LLM[LLM with strict JSON schema]
    RB --> V[Validate against<br/>ProposedProfileFields]
    LLM --> V
    V -->|ok| P[(voice_extractions.proposed_fields)]
    V -->|invalid| F[FAILED: EXTRACTION_INVALID]
    P --> D[Delete audio]
    F --> D
```

**Output schema** (`ProposedProfileFields`, Pydantic, `extra="forbid"`). Every field is optional; anything not confidently found is `null` (VOICE-005).

```json
{
  "display_name":      { "value": "Ramesh Kumar", "confidence": 0.92 },
  "primary_trade":     { "value": "mason",        "confidence": 0.88, "heard_as": "mistri" },
  "skills":            { "value": [],             "confidence": null },
  "experience_years":  { "value": 12,             "confidence": 0.90, "heard_as": "barah saal" },
  "locality_text":     { "value": "Rohtak",       "confidence": 0.85, "locality_id": "…" },
  "service_radius_km": { "value": 25,             "confidence": 0.80 },
  "expected_daily_wage_paise": { "value": 90000,  "confidence": 0.86, "heard_as": "nine hundred" },
  "availability":      { "value": null,           "confidence": null }
}
```

Validation rules after extraction: `primary_trade` must be a catalogue code (matched through `trades.synonyms`); `experience_years` 0–60; `service_radius_km` 1–50; wage ₹100–₹10,000/day; `locality_text` must resolve to a catalogue locality or the field is `null`. Values with confidence below 0.6 are returned as `null` with a `missing_fields` list that the UI asks as follow-up questions (report §4.5).

**Rule-based extractor** (default; deterministic and testable): normalises Devanagari digits and Hindi/Hinglish number words (ek…sau, "nine hundred", "barah", "pachees"); matches patterns such as `mera naam (.+?) hai`, `(\d+) saal`, `(\d+) (km|kilometre)`, `(\d+) (rupaye|rupees)`; maps trade words through the synonym list. It handles the spec's example sentence (spec §7.3) and the report's example.

**LLM extractor** (optional): sends only the transcript and the allowed trade codes, asks for the JSON schema above, sets temperature 0, and validates the response. Transcript text is not logged. The provider and its data-use terms must appear in the voice consent notice before it is enabled (VOICE-007, v0.1 §18.4).

**Evaluation**: `apps/api/tests/voice/fixtures/` holds consented test recordings and expected fields (spec §19.4). A script reports per-field accuracy; target ≥ 80% exact match on trade, experience and wage for the demo set.

### 18.11 Mock OTP behaviour and safeguards

- Generates a real random 6-digit code, stores only its HMAC, and enforces the same expiry, attempt and rate limits as a real provider (so tests exercise real logic).
- Delivers the code by writing it to the API log at INFO (`ENV=local|ci|staging` only) and, when `OTP_MOCK_ECHO=true`, by returning `dev_code` in the response so the demo UI can show it in a clearly labelled "Demo code" banner.
- The settings validator (11.14) refuses to start with `OTP_PROVIDER=mock` when `ENV=production` (AUTH-009).
- No fixed universal code (like `123456`) exists anywhere.

### 18.12 Call and WhatsApp links

- `tel:+91XXXXXXXXXX` and `https://wa.me/91XXXXXXXXXX?text=<url-encoded>` are generated server-side by `GET /assignments/{id}/contact` (16.7) so phone numbers never appear in list or search responses.
- Prefilled WhatsApp text (Hindi or English by the sender's locale): "Hello, this is about Workly job #{short_job_ref} ({trade}, {locality})." No address, no wage, no names.
- The UI labels these as "Opens your phone's dialer / WhatsApp. Workly cannot see these conversations." (v0.1 §18.6).

---

## 19. Security Architecture

### 19.1 Security objectives

1. Prevent account takeover and session replay.
2. Enforce least privilege for users and administrators.
3. Prevent cross-user data access through object identifiers.
4. Protect phone, exact location, voice, reports, and admin data.
5. Prevent marketplace abuse and unsafe automation.
6. Preserve integrity of assignments, verification, reviews, and audit records.
7. Detect and respond to abnormal behavior.

### 19.2 Security zones

| Zone | Contents | Controls |
|---|---|---|
| Untrusted client | Browser, device location, uploaded files, user input | Treat all values as untrusted; TLS; secure session handling |
| Public edge | Web/API entry, reverse proxy | TLS, request limits, security headers, approved routes |
| Application | Next.js, FastAPI, workers | Authentication, authorization, validation, safe errors |
| Data | PostgreSQL and media storage | Private network/access, least privilege, encryption, backups |
| Privileged admin | Reports, moderation, audit, role management | Narrow permissions, recent auth, reasons, audit |
| External providers | OTP, voice, optional media | Data minimization, provider controls, timeouts, contractual review |
| Operations | Logs, metrics, alerts, CI/CD | Restricted access, redaction, environment separation |

### 19.3 Authentication architecture

- OTP challenge hashed, short lived, attempt limited, and single use.
- Access JWT short lived; proposed 15 minutes.
- Refresh session persisted and revocable; proposed maximum 30 days with rotation.
- Refresh-token reuse triggers session revocation and security telemetry.
- Web refresh cookie uses Secure, HttpOnly, and appropriate SameSite/Path scope.
- Sensitive actions require recent verification.
- Suspension/session revocation is checked on sensitive operations.
- Production has no universal test OTP or seeded administrator password.

### 19.4 Authorization architecture

Use two coordinated levels:

**Coarse policy:** Does the caller possess the required capability/permission?

**Domain policy:** Does the caller own/participate in the resource and does its current state permit the action?

Example for viewing assignment contact:

- Account active.
- Valid worker or demand capability.
- Caller is an assignment participant.
- Assignment is in an approved state.
- No current suspension/block policy prevents reveal.
- Response contains only allowed contact fields.

### 19.5 Administrative security

- Separate moderator, analyst, support, technical admin, and super-admin permissions.
- Role grants restricted to super admin with recent authentication.
- Reason-required privileged mutations.
- Read-only defaults for support and analytics.
- No shared admin accounts.
- Session revocation after role removal or suspicious activity.
- Sensitive admin lookup and export activity is auditable.
- No arbitrary impersonation in the MVP; if later required, it needs explicit consent, time limits, visible banners, and enhanced audit.

### 19.6 Threat and mitigation summary

| Threat | Example | Primary mitigations |
|---|---|---|
| Account enumeration | OTP endpoint reveals registered numbers | Generic responses, uniform timing where practical, rate limits |
| OTP brute force | Repeated guesses or requests | Hashed short-lived challenge, attempt/request limits, abuse monitoring |
| Session replay | Stolen refresh token reused | Rotation, reuse detection, revocation, secure cookies |
| IDOR | Changing job/assignment/review ID | Object-level policy checks and safe 404/403 behavior |
| Mass assignment | Client submits admin or verification fields | Explicit request models and allow-listed fields |
| Overfilling | Concurrent selection creates too many assignments | Lock/atomic predicate plus database invariant |
| Duplicate command | Retry creates duplicate job/review | Idempotency keys and unique constraints |
| Stored XSS | Review/portfolio text executes markup | Safe rendering, sanitization of permitted markup, CSP |
| SQL injection | Search filters alter queries | Parameterized queries and validated sort fields |
| Malicious upload | Executable or oversized media | Type/size validation, generated keys, quarantine/scanning, controlled serving |
| Contact scraping | Automated profile/contact collection | Visibility tiers, confirmation requirements, rate limits, audit |
| Admin abuse | Moderator changes state without justification | Least privilege, reasons, immutable audit, role separation |
| Log leakage | Tokens/audio/PII appear in observability | Redaction, approved fields, restricted retention/access |
| Provider compromise | Excess data available to external service | Minimize payloads, isolate credentials, rotate secrets, contractual controls |
| CSRF | Malicious site triggers cookie-authenticated action | SameSite policy, CSRF tokens/origin checks where required |
| Denial of service | Expensive geo/voice requests flood system | Request limits, rate limits, bounded queries, async backpressure |

### 19.7 Web security headers

Apply a deliberate policy for:

- Content Security Policy.
- HTTP Strict Transport Security at the production edge.
- `X-Content-Type-Options: nosniff`.
- Referrer policy appropriate for location/profile pages.
- Frame restrictions to prevent clickjacking.
- Permissions policy disabling unnecessary device capabilities.
- Cookie scope and cross-origin restrictions.

Headers complement, rather than replace, output encoding and authorization.

### 19.8 Secret and key management

- Secrets are injected through platform secret facilities.
- Source control contains no live credentials.
- Local development uses non-production values.
- Database, OTP, voice, storage, and observability credentials are separated by environment.
- Rotation procedures are documented.
- Signing-key rotation supports a controlled verification window and revocation plan.
- CI logs redact secret values.

### 19.9 Audit events

Audit at least:

- Admin sign-in and failed privileged authorization where risk justified.
- Role grant/revoke.
- User suspension/restoration.
- Job/review/portfolio moderation.
- Mock verification decision.
- Report assignment/resolution.
- Contact or sensitive-record access where policy requires.
- Privacy-request processing.
- Configuration/match-weight changes.
- Demo reset in a non-production environment.

Audit records contain safe metadata and must not become a secondary store of sensitive report or identity content.

### 19.10 Authentication parameters

| Parameter | Value | Variable |
|---|---|---|
| OTP length / alphabet | 6 digits, `secrets.randbelow` | n/a |
| OTP lifetime | 5 minutes | `OTP_TTL_SECONDS=300` |
| Attempts per challenge | 5; then challenge is dead | `OTP_MAX_ATTEMPTS=5` |
| Resend cooldown | 30 s per phone | `OTP_RESEND_COOLDOWN_SECONDS=30` |
| OTP hash | `HMAC-SHA256(OTP_PEPPER, challenge_id ‖ code)`; constant-time compare | `OTP_PEPPER` (secret) |
| Phone lookup hash | `HMAC-SHA256(PHONE_PEPPER, e164)` | `PHONE_PEPPER` (secret) |
| Access JWT | HS256, 15 min, claims `sub` (user id), `sid` (session id), `caps` (["WORKER","DEMAND"]), `adm` (true if any admin role, no role list), `iat`, `exp`, `jti`, header `kid` | `JWT_SIGNING_KEY`, `JWT_KEY_ID`, `ACCESS_TOKEN_TTL_SECONDS=900` |
| Refresh token | `<sid>.<256-bit random>` in cookie `workly_rt`; DB stores SHA-256 of the secret | `REFRESH_ABSOLUTE_DAYS=30`, `REFRESH_IDLE_DAYS=7` |
| Cookie flags | `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` | n/a |
| CSRF for refresh/sign-out | Double-submit: `workly_csrf` cookie (readable, `Path=/`) must equal `X-CSRF-Token` header. Bearer-token routes need no CSRF token because browsers do not attach bearer headers cross-site | n/a |
| Recent authentication | OTP verified within the last 10 minutes on this session (`auth_sessions.recent_auth_at`) | `RECENT_AUTH_SECONDS=600` |
| Actions needing recent auth | Account deletion, phone change, admin role grant/revoke, privacy export, revoking all sessions | n/a |
| Session-state check | Every request checks JWT signature and expiry. Routes tagged `sensitive=True` (all `/admin/*`, contact reveal, deletion, role changes, all assignment state changes) also load the session row and user status (one indexed query) so suspension takes effect immediately | n/a |
| Admin permissions | Resolved from `admin_role_grants` on every admin request, never trusted from the token | n/a |
| Key rotation | New `JWT_SIGNING_KEY` with new `kid`; old key kept in `JWT_PREVIOUS_KEYS` for 15 minutes (one access-token lifetime) | `JWT_PREVIOUS_KEYS` |

Why HS256 and not RS256: one service both signs and verifies, so a shared secret is simpler and safe. Move to an asymmetric key only if another service must verify tokens without being able to mint them.

### 19.11 Rate limits

Implemented by `core/ratelimit.py` with fixed windows in `rate_limit_counters`:

```sql
INSERT INTO rate_limit_counters (bucket_key, window_start, count)
VALUES (:key, date_bin(:window, now(), 'epoch'), 1)
ON CONFLICT (bucket_key, window_start) DO UPDATE SET count = rate_limit_counters.count + 1
RETURNING count;   -- compare with the limit; > limit => 429
```

| Limiter name | Key | Limit | Applies to |
|---|---|---|---|
| `otp_request_phone` | phone hash | 3 per 15 min, 10 per day | `POST /auth/otp/request` |
| `otp_request_ip` | IP hash | 20 per hour | same |
| `otp_verify` | challenge | 5 attempts (in table) | `POST /auth/otp/verify` |
| `refresh` | session | 30 per hour | `POST /auth/refresh` |
| `search` | user | 60 per minute | `GET /workers/search`, `GET /jobs` |
| `job_create` | user | 10 per hour, 30 per day | `POST /jobs`, publish |
| `application_create` | user | 30 per hour | apply |
| `offer_create` | user | 30 per hour | invite |
| `contact_reveal` | user | 20 per hour | `GET /assignments/{id}/contact` |
| `voice_extraction` | user | 5 per hour | `POST /worker/voice-extractions` |
| `upload` | user | 30 per hour | `POST /media/uploads` |
| `report_create` | user | 10 per day | `POST /reports` |
| `export` | user | 2 per day | privacy export, admin CSV export |

The client IP comes from `X-Forwarded-For` only when the immediate peer is Caddy (Uvicorn `--forwarded-allow-ips` set to Caddy's address in staging/prod).

### 19.12 Permission catalogue (RBAC)

Marketplace capabilities: `WORKER`, `DEMAND`. Admin roles map to permissions:

| Permission | SUPPORT | MODERATOR | VERIFICATION_REVIEWER | ANALYST | TECH_ADMIN | SUPER_ADMIN |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `users.read` | ✓ | ✓ | | | | ✓ |
| `users.phone_lookup` (audited) | ✓ | | | | | ✓ |
| `users.suspend` | | ✓ | | | | ✓ |
| `users.revoke_sessions` | ✓ | | | | ✓ | ✓ |
| `jobs.moderate` | | ✓ | | | | ✓ |
| `reviews.moderate` | | ✓ | | | | ✓ |
| `portfolio.moderate` | | ✓ | | | | ✓ |
| `reports.read` | ✓ | ✓ | | | | ✓ |
| `reports.resolve` | | ✓ | | | | ✓ |
| `verification.review` | | | ✓ | | | ✓ |
| `analytics.read` | | ✓ (operational subset) | | ✓ | ✓ (operational subset) | ✓ |
| `analytics.export` | | | | ✓ | | ✓ |
| `audit.read` | | | | | ✓ | ✓ |
| `system.read` | | | | | ✓ | ✓ |
| `system.replay_jobs` | | | | | ✓ | ✓ |
| `contact.support_reveal` (audited, reason required) | ✓ | | | | | ✓ |
| `match_config.manage` | | | | | ✓ | ✓ |
| `roles.manage` | | | | | | ✓ |
| `demo.reset` (non-production only) | | | | | ✓ | ✓ |

Implemented as a static `ROLE_PERMISSIONS: dict[AdminRole, frozenset[Permission]]` in `identity/domain.py`, with a unit test that snapshots this table so changes are deliberate.

### 19.13 Security headers (web and API)

Set in `next.config.ts` (`headers()`) for pages and in Caddy for everything:

```text
Strict-Transport-Security: max-age=31536000; includeSubDomains        (production edge only)
Content-Security-Policy: default-src 'self';
    script-src 'self' 'nonce-{per-request}';
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: blob: https://*.tile.openstreetmap.org;
    media-src 'self' blob:;
    connect-src 'self';
    font-src 'self';
    frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), geolocation=(self), microphone=(self), payment=()
Cross-Origin-Opener-Policy: same-origin
```

`style-src 'unsafe-inline'` is needed because Motion writes inline `style` transforms; scripts remain nonce-restricted. If presigned MinIO URLs are served from a different host, add that host to `img-src` and `media-src`.

### 19.14 Upload rules

| Kind | Allowed types (verified by magic bytes with Pillow / header sniff) | Max size | Other limits |
|---|---|---|---|
| Profile photo | JPEG, PNG, WebP | 5 MB | Re-encoded to WebP, 512 px |
| Portfolio image | JPEG, PNG, WebP | 5 MB | Max 12 items per worker; re-encoded, 1280 px + 320 px thumb |
| Job photo | JPEG, PNG, WebP | 5 MB | Max 4 per job |
| Voice audio | `audio/webm`, `audio/ogg`, `audio/mp4` | 2 MB | Max 90 s; never served back to browsers |

Flow: `POST /media/uploads {kind, content_type, size_bytes}` → API validates and returns a presigned PUT URL (5-minute expiry, exact content type and length) → browser uploads directly to MinIO → `POST /media/{id}/finalize` → `media.process_image` job. Images are re-encoded, which strips EXIF/GPS metadata (PROF-009) and neutralises most malformed-file attacks. Antivirus scanning (ClamAV) is not in the MVP; `scan_state` is recorded as `NOT_SCANNED` and re-encoding is the compensating control **[A-15]**. Originals are deleted after processing.

### 19.15 Admin bootstrap and demo accounts

- The first super admin is created with a CLI command run on the server, never through the web: `python -m app.cli create-super-admin --phone +91…` (writes an audit row with actor `SYSTEM_BOOTSTRAP`) **[A-27]**.
- There are no admin passwords: admins sign in with OTP like everyone else, and admin routes require recent authentication for role changes.
- Demo admin accounts exist only in `seeds/demo.py`, which refuses to run in production.

---

## 20. Privacy Architecture

### 20.1 Privacy goals

- Collect only data needed for a declared purpose.
- Show each field only to the appropriate audience.
- Separate self-declared, mock, platform-derived, and independently verified data.
- Give users correction, visibility, consent, and deletion controls.
- Avoid unnecessary location tracking and long-lived voice data.
- Prevent operational/analytics systems from becoming uncontrolled PII copies.

### 20.2 Data classification

| Classification | Examples | Architectural treatment |
|---|---|---|
| Public marketplace content | Published trade, experience, approximate locality, moderated portfolio | Authenticated visibility by default; explicit publication state |
| Private account data | Phone number, account status, private drafts | Owner-only except narrow audited support purpose |
| Participant-protected | Exact job address, contact actions, assignment details | Assignment membership plus state authorization |
| Sensitive operational | Reports, moderation notes, security events | Restricted role access and retention |
| Sensitive processing | Raw voice, precise coordinates, consent context | Minimal storage, short retention where possible, purpose checks |
| Demonstration-only | Mock verification state and fictional evidence | Mandatory mock flag and demo labelling |
| Derived/aggregate | Ratings, match reasons, marketplace metrics | Rebuildable, minimized, access appropriate to detail |

### 20.3 Response-projection pattern

Do not fetch one rich entity and serialize it identically for everyone. Use explicit projections:

- `PublicWorkerProfile`
- `OwnerWorkerProfile`
- `ParticipantJobDetail`
- `PublicJobSummary`
- `AdminUserSummary`
- `RestrictedReportDetail`

Each projection maps only approved fields. This reduces accidental leakage when new entity fields are added.

### 20.4 Location privacy

- Device location permission is optional; manual locality selection works.
- Worker current location is not continuously tracked.
- Public distance/locality is derived server side.
- Exact home coordinates never appear in marketplace responses.
- Exact job address appears only when required for a confirmed participant.
- Match telemetry stores coarse distance bands or minimized references where exact values are unnecessary.
- General analytics excludes raw coordinates.

### 20.5 Voice privacy

- Consent precedes recording/upload/processing.
- Recording and provider-processing purposes are explained.
- Audio uses a private object reference and short retention.
- Extraction returns only supported profile fields.
- Transcript/audio is excluded from general logs and analytics.
- Users can abandon extraction without publishing the result.
- Manual corrections are ordinary profile data after user confirmation.

### 20.6 Consent enforcement

Consent is checked at the use-case boundary:

- Profile publication before making a profile discoverable.
- Voice processing before creating a provider job.
- Contact reveal according to participant/purpose rules.
- Optional notifications before non-essential delivery.

A consent record includes purpose, notice version, action, timestamp, and context. Revocation behavior depends on the purpose and must not pretend to undo processing already lawfully completed.

### 20.7 Privacy-request architecture

1. User submits and verifies a request.
2. Privacy module records request type and status.
3. Active assignments or legal/safety holds are identified.
4. Owner and admin workflows correct, export, delete, or anonymize according to policy.
5. Media and derived projections receive deletion/anonymization jobs.
6. Completion is audited without storing unnecessary exported content in the audit log.
7. Retention jobs verify orphaned objects and expired data are removed.

### 20.8 Compliance boundary

Architecture can support DPDP-aligned practices, but software alone does not establish legal compliance. Notices, lawful bases, contracts, grievance processes, retention decisions, and breach obligations require qualified review.

### 20.9 Consent purposes and notices

| Purpose code | Asked when | Required for | Withdrawal effect |
|---|---|---|---|
| `TERMS_PRIVACY` | Registration (after OTP) | Using Workly at all | Equivalent to account deletion request |
| `PROFILE_PUBLICATION` | Before first profile publish | Worker discovery (PROF-004) | Profile → `PAUSED`; existing assignments continue |
| `LOCATION_MATCHING` | First time a location is set | Distance matching (stores base/job point) | Must choose a locality only; precise point deleted, locality centroid used |
| `CONTACT_REVEAL` | Registration, with explanation | Phone shown to confirmed participants | Contact action hidden; participants see "This user prefers in-app coordination". Active assignments: explained in the UI |
| `VOICE_PROCESSING` | Each time before the first recording in a session; notice names the processor | Voice extraction (VOICE-007) | No new voice jobs; pending audio deleted |
| `OPTIONAL_NOTIFICATIONS` | Settings | Non-essential alerts (new nearby jobs) | Only transactional notifications remain |
| `MOCK_VERIFICATION_DEMO` | Before starting a mock verification | Creating demo verification records | Mock records deleted |

Each notice has a version string (e.g. `voice-v1`). Changing the notice text means a new version; the UI re-asks when the current version has no `GRANT` from the user. `privacy.has_consent(user, purpose)` reads the latest record for that purpose.

### 20.10 Field visibility by projection

"✓" = included; blank = omitted from the JSON entirely.

| Field | `PublicWorkerProfile` (search/profile) | `OwnerWorkerProfile` | `ParticipantView` (assignment counterpart, `CONFIRMED`+) | `AdminUserSummary` |
|---|:-:|:-:|:-:|:-:|
| Display name | ✓ | ✓ | ✓ | ✓ |
| Trades, experience, skills | ✓ | ✓ | ✓ | ✓ |
| Locality name | ✓ | ✓ | ✓ | ✓ |
| Distance (rounded) / display point | ✓ | | ✓ | |
| Exact base location | | ✓ (own, for editing) | | |
| Expected wages | ✓ | ✓ | ✓ | |
| Phone | | ✓ (own) | via `/contact` only | `users.phone_lookup` only |
| Trust badges (with `is_mock`) | ✓ | ✓ | ✓ | ✓ |
| Rating average + count | ✓ | ✓ | ✓ | ✓ |
| Published reviews | ✓ | ✓ | ✓ | ✓ |
| Hidden/removed reviews | | | | `reviews.moderate` |
| Portfolio (visible items) | ✓ | ✓ (all) | ✓ | ✓ |
| Publication state | | ✓ | | ✓ |
| Reports about the user | | | | `reports.read` |
| Account status | | ✓ | | ✓ |

Jobs follow the same pattern: `PublicJobSummary` (title, trade, locality, rounded distance, pay, schedule, owner's public demand summary), `ParticipantJobDetail` (adds `address_line` and exact map point once an assignment is `CONFIRMED`), `OwnerJobDetail` (everything, including applicant list).

### 20.11 Approximate location rules

- **Display point:** the exact point is snapped to a grid of about 500 m (round latitude and longitude to 0.005°) and stored as `display_location`. Only the display point is ever returned for maps.
- **Displayed distance:** computed server-side from exact points, then rounded: under 1 km → "Under 1 km"; 1–10 km → nearest 0.5 km; over 10 km → nearest 1 km.
- **Match telemetry** stores distance bands (`0-1`, `1-3`, `3-5`, `5-10`, `10+` km), not exact distances or coordinates.
- **Device geolocation** is requested only on an explicit "Use my location" tap and is used once; it is not tracked (spec §17.5).

### 20.12 Data export (access request)

`POST /privacy/requests {"kind":"ACCESS_EXPORT"}` (recent auth required) produces a JSON file containing the user's account, profile, trades, availability, jobs they own, their applications/offers/assignments, reviews they wrote and received (published only), consent history, and notifications from the last 90 days. It excludes other users' private data, internal moderation notes and security logs. The file is stored as private media, available for 7 days through a presigned link shown in `/settings/privacy`.

---

## 21. Scalability and Performance

### 21.1 Workload model

The initial workload is expected to be read heavy, with bursts around instant-job publication. Important operations have different scaling profiles:

| Operation | Characteristic | Primary resource |
|---|---|---|
| Worker search | Read heavy, geo filtered, ranked | Database spatial/relational reads and application CPU |
| Profile/job reads | Frequent, cacheable in parts | Database and web delivery |
| Job/application writes | Lower volume, correctness critical | Database transactions and locks |
| Instant publication | Fan-out side effects | Background jobs and notifications |
| Voice extraction | Slow, provider dependent | Worker concurrency and external quota |
| Media upload | Large payloads | Edge/network and object storage |
| Admin analytics | Aggregates over growing history | Database/projections |

### 21.2 Performance budgets

Proposed starting budgets on an agreed production-like environment:

- Ordinary read APIs: p95 under 500 ms, excluding third-party operations.
- Geo-ranked search: p95 under 1 second for the agreed dataset.
- Core job/application mutations: p95 under 750 ms.
- Voice extraction: asynchronous, target result within 60 seconds under normal provider behavior.
- Web core screens: measured using agreed mobile-device/network conditions, not developer hardware alone.

Budgets must be decomposed into edge, application, database, and provider time so optimization targets the actual bottleneck.

### 21.3 Database performance

- Spatial indexes on worker/job geography.
- Composite indexes matching actual status/trade/time predicates.
- Cursor pagination and deterministic tie-breakers.
- Bounded search result/candidate sets.
- Avoid N+1 queries in search cards and candidate lists.
- Connection pooling sized against database capacity, not merely API instance count.
- Short transactions and no provider calls under locks.
- Slow-query logging with safe parameter handling.
- Periodic query-plan review as data distribution changes.
- Event/audit tables monitored for growth and maintenance impact.

### 21.4 API scaling

- API instances are stateless and horizontally scalable.
- Authentication does not require sticky sessions.
- Persistent idempotency/rate-limit state works across instances.
- CPU-heavy scoring is bounded and profiled.
- Large uploads bypass unnecessary application memory buffering where possible.
- Graceful shutdown stops accepting new work and finishes or safely releases in-flight tasks.

### 21.5 Worker scaling

- Scale workers independently from APIs.
- Separate job classes or concurrency limits for voice, notifications, and cleanup.
- Use safe job claims and leases.
- Limit provider concurrency to quota.
- Prevent one poison job from blocking a queue indefinitely.
- Track queue age, attempts, and terminal failures.

### 21.6 Caching policy

Caching is introduced only after measurement. Suitable candidates:

- Trade and locality catalogues.
- Localization content.
- Public static assets.
- Short-lived aggregate dashboard values.
- Non-sensitive repeated reference data.

High-risk cache candidates:

- Available-now state.
- Position openings.
- Assignment state.
- Contact visibility.
- Admin permissions.

These require short expiry and explicit invalidation or should remain authoritative database reads.

### 21.7 Backpressure and overload behavior

- Bound worker concurrency and provider calls.
- Return `429` for abusive or excessive client request rates.
- Return `503` with retry guidance for temporary dependency saturation.
- Defer non-critical analytics/media work before core hiring writes.
- Reject oversized requests early.
- Protect database connection capacity with queues/timeouts at the application edge.
- Do not accept unlimited background jobs without monitoring queue growth.

### 21.8 Capacity verification

Load tests should include:

- Realistic locality and trade skew.
- Many workers sharing popular trade/location combinations.
- Mixed reads and writes, not reads alone.
- Concurrent final-opening selection.
- Bursty instant-job fan-out.
- Large portfolio media.
- Provider latency and rate limits.
- Soak tests for outbox/job-table growth.
- Horizontal API scaling and database connection saturation.

Published capacity claims must include dataset, instance sizes, provider conditions, and test configuration.

### 21.9 Sizing for the MVP host

| Resource | Demo / staging host | Basis |
|---|---|---|
| Host | 2 vCPU, 4 GB RAM (cloud VM) or the developer laptop (8 GB) | Pilot assumption of 200 concurrent users (5.2) |
| PostgreSQL | `shared_buffers=512MB`, `work_mem=8MB`, `max_connections=100` | 10,000 workers ≈ well under 1 GB including indexes |
| API | 2 Uvicorn workers × pool 5 (+5 overflow) | ≤ 20 DB connections |
| Worker | 1 process; default queue concurrency 4; voice concurrency 1 | Voice ≈ 5–15 s CPU per 60 s clip with Whisper `small` int8 on 2 vCPU |
| MinIO | Single node, local volume | Demo media only |
| Disk | 20 GB | DB, media, Whisper model (~0.5 GB), Docker images |

If PgBouncer is introduced later (several API containers), use transaction pooling and disable asyncpg's prepared-statement cache (`statement_cache_size=0`) or SQLAlchemy's equivalent.

### 21.10 Frontend performance budgets

Measured with Lighthouse in CI (mobile profile, throttled 4G) on `/`, `/hire/workers` and `/worker/dashboard`:

| Metric | Budget |
|---|---|
| Largest Contentful Paint | < 2.5 s |
| Interaction to Next Paint | < 200 ms |
| Cumulative Layout Shift | < 0.1 |
| First-load JavaScript per route | < 200 KB gzipped (Leaflet and Motion loaded only where used) |
| Image weight on search page | < 300 KB for the first screen (320 px thumbnails, lazy below the fold) |

Techniques: Server Components for public pages, `next/dynamic` for the map and voice recorder, `next/image`, `next/font` with subsetting, skeletons sized to final layout (avoids CLS), animations on `transform`/`opacity` only (12.10).

### 21.11 Search query budget breakdown (QAS-01)

Target p95 under 1 s for search, split as:

| Step | Budget |
|---|---|
| Caddy + network inside host | 10 ms |
| Auth, rate limit (2 small queries) | 15 ms |
| Candidate SQL (15.9), ≤ 500 rows | 150 ms |
| Python scoring + explanations (500 rows) | 30 ms |
| Badge/reputation enrichment for one page (20 rows, one batched query) | 30 ms |
| `match_events` insert | 10 ms |
| Serialisation | 10 ms |
| **Headroom** | ≈ 745 ms |

---

## 22. Reliability, Availability, and Recovery

### 22.1 Reliability goals

- Never represent an uncommitted assignment as confirmed.
- Never lose a committed business change because a notification failed.
- Never create duplicate reviews through retries.
- Preserve manual onboarding when voice fails.
- Fail closed on authorization and protected data.
- Make recovery and demo reset repeatable operational procedures.

### 22.2 Failure-mode analysis

| Failure | Potential impact | Architectural mitigation |
|---|---|---|
| Browser timeout after command | User retries and duplicates action | Idempotency key and resulting-resource query |
| Database deadlock during selection | Selection fails transiently | Bounded whole-transaction retry; client-safe conflict handling |
| Two selectors compete for final opening | Overfilled position | Lock/atomic update and invariant enforcement |
| Process crash after commit before response | Client uncertain | Idempotent retry retrieves original result |
| Outbox publisher crash | Side effect delayed | Persistent event, lease/retry, idempotent consumer |
| Duplicate outbox delivery | Duplicate notification/projection | Consumer deduplication and unique business constraints |
| Worker crash after provider call | Repeated provider operation | Job attempt record and idempotency where provider supports it |
| Voice provider timeout | Extraction pending/fails | Timeout, bounded retry, manual fallback |
| Malformed extraction | Incorrect profile data | Strict schema and required user review |
| Stale availability cache | Worker shown available incorrectly | Authoritative expiry predicate and short/no cache |
| Admin role removed but token remains | Privilege persists | Short token lifetime plus current permission/session checks on sensitive actions |
| Media deletion database/storage mismatch | Orphaned object or broken reference | Reconciling retention jobs and monitored failures |
| Analytics projection failure | Dashboard stale | Rebuild from source events/records; never affect core transactions |
| Backup exists but cannot restore | Data loss during incident | Regular restore drills, not backup-job checks alone |

### 22.3 Graceful degradation

| Capability | Degraded mode |
|---|---|
| Voice onboarding | Manual profile creation |
| Portfolio media | Text profiles and existing safe placeholders |
| Notifications | In-app resource state remains authoritative; delayed alerts |
| Marketplace analytics | Core admin operations continue; dashboard marked stale |
| Phone/WhatsApp | Assignment details remain available; external action may fail on device |
| New OTP sign-in | Existing valid sessions continue; clear provider outage state |
| Match explanation projection | Ranked basic results may continue only if correctness/eligibility remains intact |

A degraded response must be explicit when users could otherwise believe an action completed.

### 22.4 Availability and dependency policy

Core availability is primarily tied to the web/API runtime and PostgreSQL. Non-core providers must not be placed in synchronous paths where their failure unnecessarily takes down unrelated capabilities.

Health checks distinguish:

- **Liveness:** process should be restarted if unrecoverable.
- **Readiness:** instance can receive traffic and reach required dependencies.
- **Dependency health:** OTP/voice/media state for operations, not necessarily API readiness.

For example, voice-provider failure should not mark the entire API unready.

### 22.5 Backup architecture

- Managed automated PostgreSQL backups where available.
- Point-in-time recovery preferred before real-user pilot.
- Media backup/versioning policy based on object criticality.
- Separate backup credentials and protected deletion.
- Configuration/secrets recovery documented without committing secrets.
- Demo seed/reset is not a substitute for backups.

### 22.6 Recovery objectives

Proposed initial targets, subject to stakeholder approval:

- Minimal investor-demo RPO: up to 24 hours.
- Initial RTO: four hours.
- Improve both before a meaningful real-user pilot based on impact and cost.
- Measure actual restore time during drills.
- Include media, schema migrations, configuration, and provider credentials in recovery planning.

### 22.7 Disaster-recovery runbook

1. Declare incident and identify data-loss window.
2. Stop writes if continued writes would worsen inconsistency.
3. Restore database to an isolated target.
4. Validate schema, critical counts, and representative assignments.
5. Restore/reconcile required media references.
6. Deploy the matching application release/configuration.
7. Run authentication, profile, job, assignment, review, and admin smoke tests.
8. Switch controlled traffic.
9. Reprocess safe outbox/background jobs.
10. Communicate user impact and complete a post-incident review.

### 22.8 Demo resilience

- Isolated seeded environment.
- Tested reset script.
- Pre-demo full workflow rehearsal.
- Provider-status check.
- Labelled recording/fallback for voice or other external failure.
- No fabricated success state when a live dependency fails.
- Read-only architecture diagrams and runbook available during presentation.

### 22.9 Health endpoints

| Endpoint | Checks | Used by | Failure meaning |
|---|---|---|---|
| `GET /api/v1/health/live` | Process responds | Docker `healthcheck`, restart policy | Restart container |
| `GET /api/v1/health/ready` | `SELECT 1` on DB within 1 s; migrations at head (`alembic_version` matches build) | Caddy upstream health, deployment smoke test | Remove from rotation |
| `GET /api/v1/health/dependencies` (`system.read`) | MinIO bucket reachable, OTP adapter status, Whisper model loaded (reported by worker heartbeat), queue depth/oldest age | Admin System page | Degraded feature, not API outage (v0.1 §22.4) |

The worker writes a heartbeat row (`worker_heartbeats(worker_id, queues, last_seen)`) every 15 s; the System page shows a worker as down after 60 s without a heartbeat.

### 22.10 Backup and restore commands (MVP)

```bash
# infra/scripts/backup.sh  (cron on the host: daily 02:00 IST; keep 7 daily + 4 weekly)
pg_dump --format=custom --no-owner "$DATABASE_URL_BACKUP" > "backups/workly-$(date +%F).dump"
mc mirror --overwrite local/workly-media "backups/media-$(date +%F)/"

# infra/scripts/restore.sh  (into an isolated database first, v0.1 §22.7 step 3)
createdb workly_restore
pg_restore --no-owner --dbname=workly_restore "backups/workly-YYYY-MM-DD.dump"
# Validate: counts of users/jobs/assignments, a sample assignment with events, alembic_version.
```

Record each drill in `docs/runbooks/restore-log.md`: date, dump age (actual RPO), time from start to passing smoke tests (actual RTO), problems found. One drill is required before the investor demo (release gate, spec §19.6). For a cloud deployment, managed Postgres point-in-time recovery replaces `pg_dump` as the primary mechanism (23.12).

### 22.11 Demo reset procedure

`infra/scripts/demo_reset.sh` (also exposed as `POST /admin/demo/reset` with `demo.reset`, disabled when `ENV=production`):

1. Refuse unless `ENV` is `local` or `staging` and `DEMO_RESET_ENABLED=true`.
2. Stop the worker (avoid handlers running on half-reset data).
3. `alembic downgrade base && alembic upgrade head` (or `TRUNCATE … CASCADE` on all business tables for speed).
4. Empty the `workly-media` bucket; re-upload demo portfolio images from `seeds/media/`.
5. Run `seeds/catalog.py` and `seeds/demo.py`.
6. Start the worker; run the smoke script `infra/scripts/smoke.sh` (sign in as demo customer, search plumbers, verify Rakesh ranks first).
7. Write an audit row `demo.reset`.

Target: under 2 minutes end to end.

---

## 23. Deployment and Environment Architecture

### 23.1 Environments

| Environment | Infrastructure | Data | External providers |
|---|---|---|---|
| Local | Docker-based app/database where practical | Fictional and disposable | Fakes/sandboxes |
| CI | Disposable build/test services | Generated test fixtures | Contract fakes; no production secrets |
| Staging/demo | Production-like isolated deployment | Seeded and resettable demo records | Sandboxes or explicitly approved live demo providers |
| Production/pilot | Controlled managed runtime preferred | Real approved user data | Live least-privilege credentials and monitoring |

### 23.2 Deployment topology

```mermaid
flowchart TB
    Git[GitHub change and review] --> CI[CI validation and artifact build]
    CI --> Registry[Immutable artifact registry]
    Registry --> Stage[Staging/demo deployment]
    Stage --> E2E[Smoke and end-to-end verification]
    E2E --> Approval[Controlled promotion approval]
    Approval --> Prod[Production/pilot deployment]
    Prod --> Monitor[Monitoring and alerts]
    Stage --> StageDB[(Isolated staging database)]
    Prod --> ProdDB[(Protected pilot database)]
```

### 23.3 Release artifact

- Build web and API artifacts once per release candidate.
- Record immutable version/commit identifier.
- Promote the same tested artifact rather than rebuilding differently per environment.
- Include schema migration compatibility in release metadata.
- Keep environment configuration outside the artifact.
- Retain enough prior artifacts for controlled rollback.

### 23.4 Deployment sequence

1. Validate configuration and database compatibility.
2. Apply backward-compatible schema expansion.
3. Deploy new API/worker/web artifacts.
4. Run readiness and smoke checks.
5. Enable the release to users.
6. Monitor errors, latency, job failures, and business funnel anomalies.
7. Complete any resumable data backfill.
8. Remove old schema paths only in a later compatible release.

### 23.5 Rollback policy

- Application rollback is possible only if the schema remains compatible.
- A bad migration is not fixed by blindly restoring production over newer user data.
- Irreversible/destructive migrations require explicit backup and recovery planning.
- Worker and API versions must tolerate events/jobs produced during the overlapping release window.
- Feature flags, if introduced, require ownership, expiry, and tested on/off behavior.

### 23.6 Configuration classes

| Configuration | Examples | Rule |
|---|---|---|
| Public build/runtime | App name, supported locales | Safe for intended browser exposure only |
| Private runtime | Database host, provider base URLs, retention intervals | Validated and environment specific |
| Secret | Database password, provider API keys, signing keys | Secret manager only; never browser exposed |
| Domain configuration | Match weights, availability expiry, review window | Versioned, validated, auditable changes |
| Demo configuration | Seed set, reset behavior, demo accounts | Disabled/isolated outside demo environment |

### 23.7 Network policy

- Only edge/web/API entry points required for users are publicly reachable.
- Database is not exposed to the public internet.
- Workers do not need inbound public HTTP ports.
- Egress is limited to required providers where the platform supports it.
- Admin exposure may be further restricted by network/policy controls if practical.
- Internal service credentials are distinct and least privileged.

### 23.8 `docker-compose.yml` (local and demo)

```yaml
name: workly

x-api-env: &api-env
  env_file: .env
  environment:
    DATABASE_URL: postgresql+asyncpg://workly_app:${DB_APP_PASSWORD}@db:5432/workly
    MEDIA_S3_ENDPOINT: http://minio:9000

services:
  db:
    image: postgis/postgis:16-3.4
    environment:
      POSTGRES_DB: workly
      POSTGRES_USER: workly_owner
      POSTGRES_PASSWORD: ${DB_OWNER_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./infra/db/init:/docker-entrypoint-initdb.d:ro   # creates extensions + workly_app role
    ports: ["5432:5432"]                                 # local only; remove in staging
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U workly_owner -d workly"]
      interval: 5s
      retries: 20

  migrate:
    build: ./apps/api
    command: alembic upgrade head
    env_file: .env
    environment:
      DATABASE_URL: postgresql+asyncpg://workly_owner:${DB_OWNER_PASSWORD}@db:5432/workly
    depends_on: { db: { condition: service_healthy } }
    restart: "no"

  api:
    build: ./apps/api
    <<: *api-env
    command: >
      uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
      --proxy-headers --forwarded-allow-ips=*
    depends_on:
      migrate: { condition: service_completed_successfully }
      minio: { condition: service_started }
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/v1/health/live')"]
      interval: 10s

  worker:
    build: ./apps/api
    <<: *api-env
    command: python -m app.worker
    volumes:
      - whisper-models:/models
    depends_on:
      migrate: { condition: service_completed_successfully }

  web:
    build: ./apps/web
    environment:
      NEXT_PUBLIC_API_BASE: /api/v1
      NEXT_PUBLIC_TILE_URL: https://tile.openstreetmap.org/{z}/{x}/{y}.png
    depends_on: [api]

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD}
    volumes: [miniodata:/data]
    ports: ["9001:9001"]                                 # console, local only

  minio-init:
    image: minio/mc
    depends_on: [minio]
    entrypoint: >
      sh -c "mc alias set local http://minio:9000 $${MINIO_ROOT_USER} $${MINIO_ROOT_PASSWORD} &&
             mc mb --ignore-existing local/workly-media &&
             mc anonymous set none local/workly-media"
    env_file: .env
    restart: "no"

  caddy:
    image: caddy:2
    ports: ["80:80", "443:443"]
    volumes:
      - ./infra/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddydata:/data
    depends_on: [web, api]

volumes: { pgdata: {}, miniodata: {}, whisper-models: {}, caddydata: {} }
```

`infra/db/init/01-init.sql` runs once on an empty volume: `CREATE EXTENSION postgis; CREATE EXTENSION pg_trgm; CREATE EXTENSION btree_gist;` and creates the `workly_app` login role (14.11). Migrations then grant table privileges to it.

Developer convenience: `docker compose up db minio minio-init` and run `uvicorn --reload` and `next dev` on the host for hot reload; the full stack is for demos and integration testing.

### 23.9 `infra/Caddyfile`

```caddyfile
{$SITE_ADDRESS:workly.localhost} {
    encode zstd gzip

    # API: same origin, no CORS needed (v0.1 §10.3)
    handle /api/* {
        reverse_proxy api:8000 {
            header_up X-Correlation-ID {http.request.uuid}
            health_uri /api/v1/health/ready
        }
    }

    # Presigned media downloads (optional: lets the browser fetch media on the same origin)
    handle_path /media/* {
        reverse_proxy minio:9000
    }

    handle {
        reverse_proxy web:3000
    }

    header {
        X-Content-Type-Options nosniff
        Referrer-Policy strict-origin-when-cross-origin
        -Server
    }
    request_body {
        max_size 6MB
    }
    log {
        output stdout
        format json
        # Caddy logs the request URI; the API never puts secrets in query strings.
    }
}
```

`workly.localhost` works without editing `/etc/hosts`; Caddy issues a locally trusted certificate (run `caddy trust` once, or accept the browser warning for demos). In a cloud deployment set `SITE_ADDRESS=workly.example.in` and Caddy obtains a Let's Encrypt certificate automatically.

### 23.10 Environment variables

| Variable | Example (local) | Secret? | Notes |
|---|---|---|---|
| `ENV` | `local` | no | `local`, `ci`, `staging`, `production` |
| `SITE_ADDRESS` | `workly.localhost` | no | Caddy site |
| `DATABASE_URL` | `postgresql+asyncpg://workly_app:…@db:5432/workly` | yes | App role |
| `DB_OWNER_PASSWORD`, `DB_APP_PASSWORD` | random | yes | |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | `5`, `5` | no | 21.9 |
| `JWT_SIGNING_KEY` | 64 random bytes base64 | yes | 19.10 |
| `JWT_KEY_ID`, `JWT_PREVIOUS_KEYS` | `k1`, empty | no / yes | Rotation |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | no | |
| `REFRESH_ABSOLUTE_DAYS`, `REFRESH_IDLE_DAYS` | `30`, `7` | no | |
| `OTP_PROVIDER` | `mock` | no | Production must not be `mock` |
| `OTP_MOCK_ECHO` | `true` | no | Local/demo only |
| `OTP_PEPPER`, `PHONE_PEPPER`, `ANALYTICS_PEPPER` | random | yes | Never rotate `PHONE_PEPPER` without a rehash migration |
| `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS` | `300`, `5`, `30` | no | |
| `MEDIA_STORE` | `minio` | no | |
| `MEDIA_S3_ENDPOINT`, `MEDIA_S3_BUCKET` | `http://minio:9000`, `workly-media` | no | |
| `MEDIA_S3_ACCESS_KEY`, `MEDIA_S3_SECRET_KEY` | MinIO service account | yes | Not the root user |
| `MEDIA_PUBLIC_BASE` | `https://workly.localhost/media` | no | Base for presigned GETs |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | random | yes | Compose only |
| `STT_PROVIDER` | `faster_whisper` | no | |
| `WHISPER_MODEL`, `WHISPER_COMPUTE_TYPE`, `WHISPER_MODEL_DIR` | `small`, `int8`, `/models` | no | |
| `VOICE_EXTRACTOR` | `rules` | no | `rules`, `llm`, `failing` (tests) |
| `LLM_API_BASE`, `LLM_API_KEY`, `LLM_MODEL` | empty | key: yes | Only with `VOICE_EXTRACTOR=llm` |
| `VOICE_MAX_SECONDS` | `90` | no | |
| `INSTANT_DISPATCH_BATCH`, `INSTANT_RESPONSE_WINDOW_MIN`, `INSTANT_RADIUS_WIDEN_FACTOR`, `INSTANT_JOB_TTL_MIN` | `5`, `10`, `1.5`, `120` | no | Mirrors match config defaults |
| `AVAILABLE_NOW_DEFAULT_HOURS` | `4` | no | |
| `REVIEW_WINDOW_DAYS` | `7` | no | |
| `COMPLETION_AUTO_CONFIRM_HOURS` | `72` | no | |
| `DELETION_GRACE_DAYS` | `14` | no | |
| `DEMO_RESET_ENABLED` | `true` | no | Must be `false` in production |
| `LOG_LEVEL` | `INFO` | no | |
| `SENTRY_DSN` | empty | yes | Optional |
| `NEXT_PUBLIC_API_BASE` | `/api/v1` | no | Browser-visible |
| `NEXT_PUBLIC_TILE_URL` | OSM tile URL | no | Browser-visible |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | no | Shows "Demo" ribbon and demo OTP banner |

`.env.example` lists every variable with a safe local default; real `.env` files are git-ignored.

### 23.11 CI pipeline (`.github/workflows/ci.yml`)

| Job | Steps | Blocks merge? |
|---|---|---|
| `api-lint` | `ruff check`, `ruff format --check`, `mypy` (strict on `core/` and `*/domain.py`), `lint-imports` (module boundaries, 25.3) | Yes |
| `api-test` | Start `postgis/postgis:16-3.4` service; `alembic upgrade head`; `pytest -n auto --cov=app` (unit, integration, API, authz, concurrency); coverage ≥ 80% on `modules/*/domain.py` and `service.py` | Yes |
| `api-contract` | Export OpenAPI; fail if `docs/api/openapi.json` differs | Yes |
| `web-lint` | `eslint`, `tsc --noEmit` (with regenerated `schema.d.ts`), `prettier --check` | Yes |
| `web-test` | `vitest run` | Yes |
| `e2e` | `docker compose up -d --build`; seed demo; Playwright (Chromium + mobile viewport) core journeys incl. axe checks; upload trace on failure | Yes on `main` PRs |
| `security` | `pip-audit`, `npm audit --audit-level=high`, `gitleaks` | Yes for high/critical |
| `build` (on `main` and tags) | Build `api` and `web` images once, tag with commit SHA, push to GitHub Container Registry | n/a |
| `lighthouse` (nightly) | Lighthouse CI against staging, budgets from 21.10 | No (report) |

### 23.12 Optional cloud deployment **[Assumption A-06]**

For a public demo URL without managing a VM:

| Component | Service | Notes |
|---|---|---|
| Frontend | Vercel (Next.js native) | Rewrites `/api/:path*` → API URL to keep same-origin cookies |
| API + worker | Render (two services from the same image: web service and background worker) or Fly.io | Worker needs ≥ 1 GB RAM for Whisper `small` |
| Database | Neon or Supabase PostgreSQL with PostGIS enabled | Use their PITR as the backup mechanism |
| Media | Cloudflare R2 or AWS S3 | Same S3 adapter; only endpoint/credentials change |

Simplest alternative: one small VM (2 vCPU / 4 GB) running the same `docker-compose.yml` with `SITE_ADDRESS` set to a real domain. This keeps local and demo environments identical, which matters more for a two-person team than managed services. **This document recommends the single-VM option** unless the team already has accounts on the managed services.

### 23.13 Git workflow

- `main` is always deployable; work happens on short-lived branches `feat/<module>-<topic>`, `fix/...`, `docs/...`.
- Pull requests need one review from the other team member (7.1) and green CI.
- Commit messages follow Conventional Commits (`feat(hiring): reserve opening atomically (HIRE-007)`).
- Each migration is its own commit with a descriptive Alembic message; never edit a merged migration.
- Tag releases `v0.x.y`; the tag build produces the images used for the demo.

---

## 24. Observability and Operability

### 24.1 Observability objectives

- Trace one user operation across web, API, database, outbox, and provider boundaries.
- Detect technical outages and marketplace workflow anomalies.
- Diagnose provider degradation without recording sensitive payloads.
- Measure agreed quality scenarios.
- Give admins actionable operational state rather than raw logs alone.

### 24.2 Correlation model

- Edge/API creates or validates a correlation ID.
- The ID propagates through logs, domain events, background jobs, and provider calls where safe.
- Domain events also carry causation ID.
- Background jobs retain originating correlation ID and receive their own processing ID.
- Client receives correlation ID in errors for support.

Correlation IDs are not authentication tokens and contain no personal meaning.

### 24.3 Structured logging

**Include:** timestamp, severity, release, environment, module, route/job, correlation ID, safe resource ID, outcome, latency, error class.

**Exclude:** OTP, tokens, cookies, authorization headers, raw audio/transcripts, phone numbers, exact coordinates, review text, report bodies, full request/response bodies.

Logs are not the authoritative audit store.

### 24.4 Metrics

**API:**

- Request count, error count, and latency by route class.
- In-flight requests and worker/event-loop saturation where applicable.
- Rate-limit and authorization-denial rates.

**Database:**

- Connections, transaction time, deadlocks, slow queries, storage, replication/recovery state where applicable.

**Background:**

- Queue depth and oldest-job age by type.
- Attempts, retries, terminal failures, and processing duration.

**Providers:**

- OTP/voice request count, latency, timeout, rate-limit, and failure category.

**Business:**

- Registration and activation.
- Job publication by demand type.
- Time to first response.
- Assignment confirmation/completion.
- Review participation.
- Reports and resolution age.

### 24.5 Tracing

Trace high-value paths where supported:

- Sign-in challenge and session creation.
- Worker search.
- Job publication and fan-out.
- Final-opening selection.
- Voice extraction.
- Completion and review publication.

Trace attributes must follow the same sensitive-data exclusions as logs.

### 24.6 Alert matrix

| Alert | Severity | Initial response |
|---|---|---|
| Core API unavailable | Critical | Check edge/API/database readiness; invoke incident process |
| Sensitive-data exposure suspected | Critical | Contain access, revoke credentials/sessions as needed, privacy/security escalation |
| Assignment write failures elevated | High | Inspect database/locks/release; pause affected deployment if needed |
| Privileged authorization anomaly | High | Inspect audit/session activity and restrict admin access if required |
| OTP provider widespread failure | High | Provider status/failover communication; protect retry limits |
| Search p95 sustained above target | Medium | Inspect query plans, load, and candidate volume |
| Voice queue age elevated | Medium | Check provider quota/worker saturation; communicate manual fallback |
| Outbox terminal failures | Medium | Inspect poison event/handler; replay after correction |
| Analytics projection delayed | Low/Medium | Mark dashboard freshness; rebuild without affecting core flows |
| Backup/restore verification failure | High | Restore capability before further high-risk releases |

### 24.7 Operational dashboards

Separate dashboards for:

- Service health.
- Database and background jobs.
- External providers.
- Security/admin activity.
- Marketplace funnel.
- Demo readiness.

Every dashboard should show data freshness and environment to avoid acting on stale or wrong-environment information.

### 24.8 Required runbooks

- API/database outage.
- OTP outage and abuse spike.
- Voice backlog/provider failure.
- Outbox/job replay and dead-letter handling.
- Suspected account/session compromise.
- Sensitive-data exposure.
- Database restore and media reconciliation.
- Admin role compromise.
- Migration rollback/forward recovery.
- Investor-demo reset and rehearsal.

### 24.9 Log format

One JSON object per line on stdout. Example (API request):

```json
{"ts":"2026-12-07T03:41:10.218Z","level":"info","event":"http.request",
 "env":"staging","release":"v0.4.0+3f2c1ab","module":"hiring",
 "route":"POST /api/v1/applications/{id}/select","status":409,
 "error_code":"POSITION_ALREADY_FILLED","latency_ms":42,
 "correlation_id":"01JZK3N7J3K7N6W8R4M8F4Q2E7","user_ref":"u_7f3a…","resource_id":"a91c…"}
```

- `user_ref` is a truncated HMAC of the user ID, enough to group a user's requests without logging the ID itself.
- The `structlog` redaction processor drops keys named `authorization`, `cookie`, `set-cookie`, `phone`, `phone_e164`, `code`, `otp`, `access_token`, `refresh_token`, `transcript`, `address_line`, `lat`, `lng`, `location`, `description`, `comment`, and truncates any string value over 200 characters. A unit test feeds it a payload with each key and asserts the output (v0.1 §25.5 log-redaction inspection).
- Background jobs log `event=job.finished` with `job_type`, `attempt`, `outcome`, `duration_ms`, `correlation_id` (from the originating request).

### 24.10 Metrics available without extra infrastructure

| Metric | Source | Shown on |
|---|---|---|
| Requests/min, error rate, p50/p95 latency by route class | `api_request_stats` histogram buckets | `/admin/system` |
| Queue depth and oldest pending age per queue | `SELECT queue, count(*), min(run_at) FROM background_jobs WHERE status IN ('PENDING','RETRY') GROUP BY queue` | `/admin/system` |
| DEAD jobs (last 24 h) with error codes | `background_jobs` | `/admin/system` (with Replay) |
| Worker heartbeat | `worker_heartbeats` | `/admin/system` |
| OTP requests, verifications, failures | `product_events` + `api_request_stats` (auth class) | `/admin/system` |
| Voice extractions: count, success rate, median duration | `voice_extractions` | `/admin/system` |
| Marketplace KPIs (spec §3.4) | `daily_metrics` (nightly rollup) + live counts | `/admin`, `/admin/analytics` |
| DB size, connections, slowest queries | `pg_database_size`, `pg_stat_activity`, `pg_stat_statements` (extension enabled) | `/admin/system` (TECH_ADMIN) |

Optional add-ons (not required for the demo): `prometheus-fastapi-instrumentator` exposing `/metrics` to Prometheus + Grafana; Sentry for error aggregation (frontend and backend) with PII scrubbing on.

### 24.11 Alert delivery in the MVP

With no paging system, alerts are rows in an `ops_alerts` view evaluated every minute by the scheduler and shown as a red banner on `/admin` for TECH_ADMIN and SUPER_ADMIN users:

| Condition | Severity (24.6) |
|---|---|
| `/health/ready` failing (checked by the worker) | Critical |
| 5xx rate > 5% over 5 minutes | High |
| Any `hiring.*` command 5xx in the last 5 minutes | High |
| Oldest pending `default` job > 5 min, or `voice` job > 3 min | Medium |
| Worker heartbeat missing > 60 s | High |
| DEAD jobs > 0 in the last hour | Medium |
| Last successful backup > 26 h ago (backup script writes a marker row) | High |

Before a real-user pilot, route Critical/High to email or a chat webhook.

---

## 25. Architecture Verification and Testing

### 25.1 Verification approach

Architecture is verified through executable scenarios, not document review alone. Tests must exercise the deployed boundaries and actual database behavior.

### 25.2 Architecture test layers

| Layer | Verification target |
|---|---|
| Domain unit tests | State machines, weights, expiry, review eligibility, normalized components |
| Database integration | Constraints, spatial retrieval, transactions, locks, migrations, outbox claims |
| API contract | Schemas, error taxonomy, pagination, idempotency, versions |
| Authorization matrix | Every role/resource/state combination for sensitive operations |
| Provider contract | Normalized success, timeout, malformed output, quota, retry |
| End-to-end | Real browser workflows on the release artifact |
| Performance | Query and workload quality scenarios under realistic skew |
| Resilience | Worker crash, duplicate delivery, provider outage, uncertain client retry |
| Recovery | Database/media restore and reconciliation |
| Accessibility | Core worker/demand/admin keyboard and assistive-technology journeys |

### 25.3 Architecture fitness checks

Where practical, automate checks that:

- API modules do not import provider SDKs directly.
- Domain modules do not depend on web frameworks.
- Cross-module persistence access is restricted.
- Public response models do not serialize unrestricted database entities.
- New privileged mutations emit audit records.
- New asynchronous handlers define idempotency and retry behavior.
- New unbounded endpoints implement pagination and rate limiting where appropriate.
- New background events exclude prohibited sensitive fields.
- New API changes preserve compatibility or declare a version migration.

### 25.4 Concurrency proof cases

Mandatory executable tests:

1. Two selections for one final opening: exactly one succeeds.
2. Two identical application retries: one effective application.
3. Duplicate completion requests: one valid transition and one safe response/conflict.
4. Duplicate review submissions: one review per participant.
5. Outbox delivered twice: no duplicate business effect.
6. Job edit with stale version: conflict rather than silent overwrite.
7. Offer acceptance concurrent with expiry: one deterministic valid outcome.
8. Admin suspension concurrent with privileged request: sensitive policy behaves according to current state.

### 25.5 Security verification

- Automated object-level authorization matrix.
- OTP request/guess/replay testing.
- Refresh rotation and reuse testing.
- Admin privilege escalation testing.
- CSRF/CORS/cookie policy checks.
- XSS and SQL-injection tests on text/search inputs.
- Malicious media and content-type tests.
- Contact and exact-location response inspection.
- Dependency and secret scanning.
- Log/trace/analytics redaction inspection.
- Backup and admin-access control review.

### 25.6 Performance verification

Test against the agreed initial dataset with:

- Popular trades and locality hotspots.
- Typical and worst-case service radii.
- Available-now expiry distribution.
- Multi-position projects.
- Review/reputation history.
- Concurrent API and worker load.
- Measured p50/p95/p99 latency and database utilization.

Do not infer nationwide scalability from a small synthetic benchmark.

### 25.7 Recovery verification

A recovery test passes only when:

- Database restores successfully.
- Application release and schema align.
- Representative users can authenticate.
- Job/assignment/review state is consistent.
- Media references are usable or reconciled.
- Outbox jobs resume without duplicate effects.
- Actual RTO/RPO are recorded and compared with targets.

### 25.8 Architecture sign-off evidence

- Quality scenarios mapped to test reports.
- Reviewed ADRs.
- Data-flow and trust-boundary review.
- Performance and concurrency results.
- Restore-drill evidence.
- Known limitations and accepted risks.
- Deployment/rollback/runbook rehearsal.
- Documentation updated to match actual implementation.

### 25.9 Test tooling and layout

```text
apps/api/
├── app/modules/<m>/tests/       Unit + service + API + authz tests per module
└── tests/
    ├── conftest.py              Testcontainers PostGIS (session scope), per-test transaction rollback,
    │                            fake clock, factories, authenticated client fixtures per role
    ├── factories.py             factory_boy-style builders: make_worker(...), make_job(...)
    ├── concurrency/             test_final_opening.py, test_dispatch_accept_race.py, test_duplicate_review.py
    ├── authz/                   test_object_level_matrix.py (every {id} route × foreign user)
    ├── contract/                Provider fakes: OTP timeout, STT failure, malformed extractor output
    ├── voice/fixtures/          Consented sample recordings + expected fields
    └── architecture/            test_module_boundaries.py, test_no_orm_in_responses.py
apps/web/
├── src/**/*.test.tsx            Vitest + Testing Library
└── e2e/                         Playwright specs: onboarding-manual, onboarding-voice, instant-dispatch,
                                 project-multi-position, employment, completion-review, admin-moderation,
                                 privacy-deletion, keyboard-only, mobile-360
```

Database tests run against real PostGIS (not SQLite) because spatial queries, partial unique indexes, `SKIP LOCKED` and row locking are what is being verified.

### 25.10 Example: concurrency proof for the final opening (QAS-02)

```python
@pytest.mark.asyncio
async def test_only_one_selection_fills_the_last_opening(api, factories):
    """QAS-02 / HIRE-007: 20 concurrent selections, 1 opening, exactly 1 winner."""
    owner = await factories.demand_user()
    job = await factories.published_job(owner=owner, demand_type="PROJECT", openings=1)
    applications = [await factories.application(job.positions[0]) for _ in range(20)]

    async def select(app):
        return await api.as_user(owner).post(
            f"/api/v1/applications/{app.id}/select",
            json={"expected_version": app.version},
            headers={"Idempotency-Key": str(uuid4())},
        )

    responses = await asyncio.gather(*(select(a) for a in applications))

    assert sorted(r.status_code for r in responses) == [201] + [409] * 19
    assert all(r.json()["error"]["code"] == "POSITION_ALREADY_FILLED"
               for r in responses if r.status_code == 409)
    position = await factories.reload(job.positions[0])
    assert position.filled_count == 1 and position.status == "FILLED"
```

The API client fixture uses a real connection pool (not a single shared session) so the requests truly race in PostgreSQL. Because of that, tests in `tests/concurrency/` cannot use the per-test rollback fixture; they use a `clean_db` fixture that truncates business tables after the test instead.

### 25.11 Architecture tests (fitness checks from v0.1 §25.3)

| Check | How |
|---|---|
| Modules import each other only via `public.py` | `import-linter` contracts in `pyproject.toml` (`forbidden` imports of `app.modules.*.models`/`repository` from other modules) |
| Domain code has no FastAPI/SQLAlchemy imports | `import-linter` contract on `app.modules.*.domain` |
| No route returns an ORM object | Test walks `app.routes` and asserts every route has a Pydantic `response_model` that is not an ORM class |
| Privileged mutations audit | Test enumerates routes under `/admin` with non-GET methods and asserts each calls `audit.record` (via a spy) |
| Handlers declare retry policy | Registry test: every `@job_handler` has `max_attempts` and a typed payload |
| Unbounded lists paginate | Test asserts every GET returning a list accepts `limit`/`cursor` |
| No secrets or PII in events | Test inspects payload models of all job types for forbidden field names (24.9 list) |

### 25.12 Requirement traceability

Test names include requirement IDs (`test_hire_007_...`, `test_qas_02_...`). A small script (`scripts/trace.py`) greps tests for IDs and produces `docs/traceability.md` listing every Must requirement from the spec with its tests. Release gate (spec §19.6): every Must ID has at least one test.

### 25.13 Definition of done (per feature)

A feature is done when (spec §21.1 delivery rule, made checkable):

- [ ] API endpoint(s) implemented with request/response schemas, examples and documented error codes.
- [ ] Domain transitions added to the transition table with unit tests.
- [ ] Authorization tests: owner allowed, foreign user denied (404/403), wrong capability denied.
- [ ] Conflict and retry tests where the endpoint is a command (idempotency, stale version).
- [ ] Migration written, applied in CI from empty and from the previous release.
- [ ] Jobs/notifications/audit effects implemented and tested.
- [ ] UI implemented for mobile (360 px) and desktop, with loading, empty, error and permission-denied states, animations per 12.10 and reduced-motion fallback.
- [ ] i18n strings added in English and Hindi.
- [ ] Playwright journey updated if the feature is part of the demo story.
- [ ] Docstrings/comments per 11.13; this document updated if behaviour differs from it.

---

## 26. Trade-Off Analysis

### 26.1 Modular monolith versus microservices

| Concern | Modular monolith | Microservices at MVP |
|---|---|---|
| Delivery speed | High: one deployment and transaction model | Lower: service contracts, networking, distributed debugging |
| Hiring consistency | Straightforward database transactions | Requires distributed consistency/saga design |
| Operational cost | Low to moderate | Higher even at low traffic |
| Independent scaling | Limited to whole API/worker units | Strong when a service has distinct load |
| Team ownership | Logical module ownership | Strong independent deployability with mature teams |
| Failure isolation | Partial; modules share runtime | Potentially stronger, but network failures increase |
| MVP suitability | **Recommended** | Not justified without additional drivers |

**Decision:** begin with a modular monolith. Preserve clear interfaces so voice, notifications, media, or matching can be extracted independently later.

### 26.2 PostgreSQL/PostGIS versus separate search platform

**PostgreSQL/PostGIS advantages:**

- One authoritative transactional store.
- Strong geographic support for local discovery.
- Less operational infrastructure.
- Candidate data remains current with profile/job transactions.

**Separate search-platform advantages:**

- Specialized full-text/relevance capabilities.
- Potentially better scaling for very large search workloads.
- Rich search indexing operations.

**MVP trade-off:** PostGIS is sufficient for the stated local discovery baseline. A separate search platform would add synchronization, indexing lag, and another recovery path. Reconsider when measured search complexity or scale exceeds PostgreSQL capability.

### 26.3 Database-backed jobs versus dedicated message broker

**Database-backed jobs:**

- Transactional outbox in the same store.
- Fewer deployment dependencies.
- Easy inspection and recovery at modest volume.
- Polling/locking and table growth require management.

**Dedicated broker:**

- Higher-throughput messaging and routing features.
- Better suited to many independent consumers/services.
- Additional infrastructure, monitoring, and delivery semantics.

**MVP trade-off:** use persisted database jobs/outbox with strict idempotency. Introduce a broker only when throughput, routing, or service extraction warrants it.

### 26.4 Synchronous versus asynchronous matching

**Synchronous search matching** gives users immediate ranked results and is appropriate for bounded local candidate sets.

**Asynchronous matching/fan-out** is appropriate for background alerts after job publication.

Using only asynchronous matching would complicate search UX; using only synchronous fan-out would make job publication slow and provider dependent. The architecture uses both according to purpose.

### 26.5 Raw rating average versus confidence-adjusted reputation

| Approach | Benefit | Risk |
|---|---|---|
| Raw average | Simple and easy to explain | One review can dominate ranking; new workers unstable |
| Confidence-adjusted | Accounts for sample size and cold start | Requires explanation and parameter tuning |
| Reviews excluded from ranking | Maximum simplicity | Loses stated reputation signal |

**Decision:** use confidence-adjusted reputation for ranking while displaying actual average and review count to users.

### 26.6 JWT-only versus server-backed sessions

**Long-lived JWT-only:** simple request verification but difficult revocation after suspension or role removal.

**Server-backed session for every request:** strong control but more state and lookup cost.

**Chosen hybrid:** short-lived access JWT plus persisted rotating refresh sessions and current-state checks on sensitive actions. This balances stateless ordinary API verification with operational revocation.

### 26.7 Rich entity serialization versus explicit response projections

Serializing database entities directly is initially fast but tends to leak new private fields. Explicit public/owner/participant/admin projections require more code but make exposure deliberate.

**Decision:** explicit response projections for sensitive resources.

### 26.8 One job table versus separate products for each demand type

Separate applications or entirely unrelated models would fragment worker identity and reputation. One job/position model with demand-specific validation supports common lifecycle behavior while allowing different fields and rules.

**Trade-off:** shared models must avoid accumulating nullable fields without domain discipline. Demand-specific validators and revisions keep behavior coherent.

### 26.9 Real providers versus deterministic demo substitutes

| Option | Benefit | Risk |
|---|---|---|
| All real providers | Authentic demonstration | Outage/quota variability |
| All simulated | Deterministic | Weak proof of integration and user trust risk if mislabelled |
| Hybrid | Real core integration with labelled fallback | Requires rehearsal and honest presentation |

**Decision:** real configured OTP/voice paths where feasible, manual/core fallback, and clearly labelled recorded or simulated demo fallback only when needed.

### 26.10 Strong versus eventual consistency

| Workflow | Required consistency |
|---|---|
| Position fill, assignment, review rights, role grants | Strong transactional |
| Notifications, media transformations, voice extraction | Eventual |
| Reputation/work-history projections | Eventual but rebuildable |
| Analytics dashboards | Eventual with visible freshness |

This avoids both unnecessary global locking and unacceptable business ambiguity.

### 26.11 What this MVP deliberately simplifies

| Area | Fuller design | MVP simplification | What it costs | When to revisit |
|---|---|---|---|---|
| Messaging | Broker (RabbitMQ/Redis Streams) | `background_jobs` table | Polling load; ~hundreds of jobs/s ceiling | Sustained queue age growth (24.11) |
| Caching | Redis | None beyond in-process catalogue cache | Every search hits PostgreSQL | Search p95 approaches budget at pilot load |
| Real-time updates | WebSockets/SSE | 15 s polling on active screens | Up to 15 s delay seeing the other party's action | Instant dispatch UX feedback from pilot users |
| OTP | Real SMS provider | Mock sender | No real phone verification in the demo | Before any real user |
| Media security | AV scanning, separate media domain | Re-encode images; private bucket; presigned URLs | Lower assurance against crafted files | Before accepting uploads from real users |
| Observability | Prometheus, Grafana, tracing, paging | JSON logs + DB stats table + admin banner | No historic dashboards beyond 30 days; no paging | Real-user pilot |
| Search | Dedicated search index | PostGIS + Python scoring | No fuzzy text search over descriptions | Text relevance becomes a requirement |
| Multi-instance | Several API/worker hosts, load balancer | One host, scalable by `--scale` | Single point of failure | Availability target above demo level |

These are reversible because each sits behind an interface (adapter, `jobsqueue.enqueue`, `MediaStore`), consistent with v0.1 §6.1 "measure before distributing".

### 26.12 Instant dispatch: first-to-accept versus customer selection

| Approach | Benefit | Risk | Used where |
|---|---|---|---|
| First to accept is assigned (report) | Fastest fill for urgent work; matches the prototype and report evaluation measure "Instant acceptance rate" | Customer does not choose between respondents; a lower-ranked worker can win by tapping first | Default for Instant **[A-01]** |
| Customer selects among respondents (spec) | Customer control; can compare explanations | Slower; workers wait without knowing if they are chosen | Fallback after dispatch rounds and for customers who invite manually |
| Hybrid: collect responses for N minutes, auto-select highest score | Combines ranking and speed | More complex to explain; still needs a timer | Not in MVP; candidate for evaluation |

Because only the top-ranked five are offered in each round, first-to-accept still favours well-matched workers. The trade-off is recorded in ADR-018.

### 26.13 Local Whisper versus hosted speech APIs

| Option | Benefit | Risk |
|---|---|---|
| Local `faster-whisper` (chosen) | Free, offline demo, audio never leaves the host (simpler consent notice) | CPU-bound (5–15 s per clip on 2 vCPU); accuracy on noisy audio and regional accents is limited (report §5.3) |
| Hosted STT API | Faster, often better Hindi accuracy | Cost, network dependency, third-party processing disclosure |

The `Transcriber` adapter lets the team switch if the voice-accuracy evaluation (18.10) misses its target.

---

## 27. Evolution and Scalability Roadmap

### 27.1 Stage 0 — Architecture baseline

Deliver:

- Module boundaries and ownership.
- Transactional job/hiring/review invariants.
- PostGIS retrieval and application scoring.
- Outbox/background jobs.
- Provider adapters.
- Explicit privacy projections.
- Structured observability and recovery runbooks.

### 27.2 Stage 1 — Pilot optimization

Trigger: real usage measurements.

Possible actions:

- Tune indexes and candidate retrieval.
- Add caching for catalogues and selected aggregates.
- Optimize web media delivery.
- Add API/worker instances.
- Introduce dedicated background queues by workload class.
- Improve aggregate projections and dashboard freshness.
- Refine match configuration using evaluated outcomes.

### 27.3 Stage 2 — Selective infrastructure separation

Possible triggers and responses:

| Trigger | Response |
|---|---|
| Voice workload saturates workers/provider quota | Isolate voice workers and autoscale independently |
| Notification throughput/routing outgrows database jobs | Introduce dedicated broker/notification infrastructure |
| Search exceeds PostGIS performance or needs advanced relevance | Evaluate dedicated search index with explicit synchronization and recovery |
| Analytics queries affect transactional database | Move approved events/projections to analytical storage |
| Media traffic dominates application/network | Strengthen direct object delivery and CDN strategy |
| Multi-region or large-market requirements emerge | Reassess data locality, latency, and marketplace partitioning |

### 27.4 Stage 3 — Selective service extraction

A module is a candidate for service extraction only when at least one clear driver exists:

- Independent scaling requirement.
- Independent release/team ownership.
- Distinct security/data-isolation requirement.
- Provider isolation requiring separate availability behavior.
- Runtime technology mismatch.

Before extraction, define:

- API/event contracts and compatibility.
- Data ownership and migration.
- Transaction/consistency replacement.
- Retry/idempotency and duplicate behavior.
- Observability/correlation.
- Deployment/rollback.
- Backup/recovery.
- Operational ownership and SLOs.

### 27.5 Payments evolution

Payments must be designed as a new financial domain, not an extra `paid` boolean:

- Ledger and reconciliation.
- Provider integration and webhook security.
- Escrow/commission policy.
- Refunds, disputes, and chargebacks.
- KYC/AML/tax review.
- Fraud controls.
- Financial audit and retention.

### 27.6 Native application evolution

The existing REST/domain architecture can support native clients if:

- Authentication/session design supports mobile secure storage.
- API contracts remain client agnostic.
- Voice/media upload flows are reusable.
- Notification architecture gains approved mobile push channels.
- Version compatibility supports slower client upgrade cycles.

### 27.7 Real verification evolution

Real identity/background integrations require a new threat/privacy review:

- Lawful purpose and consent.
- Provider certification/integration requirements.
- Evidence retention and tokenization.
- Verification result versus raw-document separation.
- Revocation, expiry, correction, and appeals.
- Stronger admin and access audit.

Existing mock states must not be silently converted into verified states by a configuration change alone.

### 27.8 Twelve-week build plan mapped to this architecture

Aligns the spec's §21 plan and the report's eight phases (§4.2) with concrete architecture deliverables. Each week ends with a demoable, tested increment (25.13).

| Week | Report phase | Backend deliverables (Neeraj lead unless noted) | Frontend deliverables (Manish lead) | Exit check |
|---|---|---|---|---|
| 1 | Phase 1 | Repo (11.10), Compose stack (23.8), `core/` (config, DB, errors, logging, correlation), CI skeleton | Next.js app shell, Tailwind tokens, motion tokens, i18n setup, MSW | `docker compose up` shows the landing page and `/api/v1/health/ready` = 200 |
| 2 | Phase 1 | Alembic migrations for identity, catalog, workers, jobs, hiring, trust tables (14.9); seeds (14.13); `jobsqueue` + worker loop (10.8) | Design-system components (12.7), layouts per breakpoint (12.9) | Migrations apply from empty in CI; seeds load 28 workers |
| 3 | Phase 2 | `identity`: OTP mock, verify, refresh rotation, sign-out, capabilities, RBAC skeleton (19.10–19.12) | Sign-in, OTP, role selection; session store and API client (12.11) | Playwright: sign in as worker and as customer |
| 4 | Phase 2 | `workers`: profile CRUD, trades, availability + expiry jobs, publish with consent | Manual onboarding wizard, profile editor, preview, availability toggle | Worker publishes a profile; it is not searchable while paused |
| 5 | Phase 3 | `matching`: candidate SQL (15.9), scoring (15.8), explanations, `match_events`, `/workers/search`, `/jobs` feed (Manish owns scoring; Neeraj owns SQL/indexes) | Worker search with filters, score bar, map (12.14), job feed | Report Table 5.1 regression test passes; search p95 measured |
| 6 | Phase 4 | `jobs`: drafts, three demand types, positions, revisions, publish/close/expire | Job-post wizard (12.12) with live eligible-count preview | All three demand types publish and appear in the job feed |
| 7 | Phase 4 | `hiring`: applications, offers, selection with opening reservation (13.8), assignments, Instant dispatch (13.7, Manish) | Candidates screen, worker applications/offers, Instant dispatch radar | Concurrency tests (25.10) pass; Instant demo scenario works end to end |
| 8 | Phase 5 | `media` (presigned upload, image processing); `voice` pipeline (18.10) with rule-based extractor (Manish) | Voice recorder and review UI (12.15), portfolio upload | Voice example sentence → correct proposed fields; manual fallback works with voice disabled |
| 9 | Phase 6 | Completion flow, `reviews` (rights, blind publish, aggregates), `verification` mock badges, `safety` blocks/reports | Completion actions, review forms (14.10), trust badges with "Demo" label, report form | Two-sided review publishes after both submit; reputation changes ranking |
| 10 | Phase 7 | `admin` endpoints, `audit`, `privacy` (consents, export, deletion), notifications inbox, analytics rollup | `/admin/*` pages (12.16), settings/privacy, notifications | Moderator hides a review and the audit row appears; deletion request scheduled |
| 11 | Phase 8 | Hardening: authz matrix, rate limits, security headers, k6 load test, backup + restore drill | Accessibility pass (axe, keyboard), Lighthouse budgets, reduced-motion check, Hindi copy review | Release-gate checklist (spec §19.6) mostly green |
| 12 | Phase 8 | Demo reset script, runbooks, docs and ADR status updates, final OpenAPI/Postman export | Demo polish, landing page, rehearsal | Full demo story (spec §3.5) runs twice in a row on the release build |

Buffer: weeks 11–12 absorb slippage. If a week slips, cut in this order: LLM extractor (rules stay), data export, repeat-hire invite, admin analytics charts (keep tables), map clustering.

### 27.9 Mapping report phases to SAD sections

| Report phase (§4.2) | SAD sections that define it |
|---|---|
| 1. Data model and schema | 9.5, 14.9–14.13 |
| 2. Registration and profiles | 11.2–11.3, 13.1, 13.13, 19.10, 20.9 |
| 3. Search and geo-matching | 15 (all), 21.11 |
| 4. Job posting, Instant dispatch, applications | 11.4–11.5, 13.2–13.3, 13.7–13.11 |
| 5. Voice/Hindi profile AI | 13.4, 18.10, 12.15, 20.5 |
| 6. Trust and reviews | 11.7, 13.5, 14.10, 20.10 |
| 7. Admin and privacy controls | 11.8, 12.16, 19.12, 20 |
| 8. Testing and documentation | 25, 11.13, 23.11 |

---

## 28. Architecture Decision Records

The following are draft ADRs. Each should move from **Proposed** to **Accepted** only after implementation review.

### ADR-001: Use a modular monolith for the MVP

**Status:** Proposed  
**Context:** A small team must deliver reliable core workflows quickly. Hiring requires strong transactional consistency.  
**Decision:** One FastAPI deployment with explicit domain modules and a same-code background worker.  
**Consequences:** Faster delivery and simpler operations; shared runtime and database require disciplined boundaries and testing.  
**Alternatives:** Microservices; serverless function-per-endpoint.  
**Revisit when:** Independent scaling/team ownership or isolation needs are measured.

### ADR-002: Use PostgreSQL/PostGIS as the authoritative transactional store

**Status:** Proposed  
**Context:** Workly needs relational transactions and geographic discovery.  
**Decision:** PostgreSQL owns core business data and PostGIS supports location retrieval.  
**Consequences:** One consistency/recovery model; database capacity and query tuning become central operational concerns.  
**Alternatives:** Separate document database plus search index; dedicated geospatial service.

### ADR-003: Keep core commands synchronous and side effects asynchronous

**Status:** Proposed  
**Context:** Users need immediate authoritative hiring outcomes, while voice/notifications can be slow or unreliable.  
**Decision:** REST commands commit core state synchronously; outbox jobs handle side effects.  
**Consequences:** Clear response semantics and resilient side effects; clients must handle pending async states.  
**Alternatives:** Fully synchronous request orchestration; fully asynchronous command processing.

### ADR-004: Use a transactional outbox and persisted background jobs

**Status:** Proposed  
**Context:** Business commits and asynchronous work must not diverge after process failure.  
**Decision:** Write outbox rows in business transactions and process persisted jobs idempotently.  
**Consequences:** Reliable recovery without a broker initially; polling, job cleanup, and duplicate handling require engineering.  
**Alternatives:** Fire-and-forget tasks; dual writes to broker/database; dedicated broker from day one.

### ADR-005: Use short-lived access JWTs with rotating refresh sessions

**Status:** Proposed  
**Context:** APIs benefit from stateless token verification, but account suspension and token theft require revocation.  
**Decision:** Short-lived access JWTs, persisted refresh sessions, rotation, and sensitive-operation current-state checks.  
**Consequences:** Balanced performance/control; refresh storage and reuse detection are required.  
**Alternatives:** Long-lived JWT only; database session lookup for every request.

### ADR-006: Enforce object-level domain authorization on the server

**Status:** Proposed  
**Context:** Marketplace users and admins access overlapping resources with different visibility.  
**Decision:** Combine capability/permission policies with ownership, participation, and state checks in use cases.  
**Consequences:** More explicit policy code and testing; significantly reduced cross-user exposure risk.  
**Alternatives:** Role checks only; frontend-controlled visibility.

### ADR-007: Use explicit API response projections

**Status:** Proposed  
**Context:** Profiles, jobs, reports, and assignments contain fields for different audiences.  
**Decision:** Separate public, owner, participant, and admin response models.  
**Consequences:** Additional mapping code; lower risk of accidental field disclosure.  
**Alternatives:** Serialize ORM entities directly; one unrestricted response filtered by frontend.

### ADR-008: Retrieve candidates with PostGIS and score in application code

**Status:** Proposed  
**Context:** Local search needs geographic efficiency and testable, explainable ranking.  
**Decision:** Database hard retrieval/filtering followed by application component scoring.  
**Consequences:** Transparent weight tests and versioned explanations; data transfer/query shape require profiling.  
**Alternatives:** Entire score in SQL; external search engine; application retrieval of broad unfiltered data.

### ADR-009: Treat voice extraction as unconfirmed input

**Status:** Proposed  
**Context:** Speech/LLM output can be inaccurate and provider dependent.  
**Decision:** Asynchronous extraction, strict schema validation, user review, and manual fallback.  
**Consequences:** Extra review UI/job state; prevents silent publication of fabricated fields.  
**Alternatives:** Direct provider-to-profile writes; synchronous voice requests.

### ADR-010: Keep verification, reputation, and moderation separate

**Status:** Proposed  
**Context:** Identity, skill, reviews, and safety outcomes have different evidence and ownership.  
**Decision:** Separate modules/records and display signals rather than one mutable trust flag.  
**Consequences:** More concepts and joins/projections; clearer claims, revocation, and policy handling.  
**Alternatives:** One `trust_score` or `verified` field.

### ADR-011: Use database-backed media references and a storage adapter

**Status:** Proposed  
**Context:** Media ownership/moderation belongs to Workly, but binary storage may change providers.  
**Decision:** Store generated object references and metadata in PostgreSQL; access binaries through an adapter.  
**Consequences:** Provider portability and controlled authorization; deletion/reconciliation jobs required.  
**Alternatives:** Public permanent URLs stored as domain truth; binary blobs in transactional tables.

### ADR-012: Use same-origin edge routing for web and API where practical

**Status:** Proposed  
**Context:** Browser session security and CORS complexity matter for the web MVP.  
**Decision:** Route web and `/api/*` through one public origin to Next.js and FastAPI respectively.  
**Consequences:** Simpler cookie/origin policy; reverse-proxy correctness becomes deployment-critical.  
**Alternatives:** Separate API origin with cross-origin credential configuration.

### ADR-013: Version matching configuration and job terms

**Status:** Proposed  
**Context:** Rankings and accepted work terms must remain explainable after future edits.  
**Decision:** Store match-version references and immutable job/assignment terms revisions.  
**Consequences:** Additional records and migration discipline; improved auditability and dispute handling.  
**Alternatives:** Mutable current configuration only; overwrite job terms in place.

### ADR-014: Keep payments and live verification outside the MVP dependency graph

**Status:** Proposed  
**Context:** These capabilities add financial/regulatory/security complexity not required for the core investor demonstration.  
**Decision:** No payment or live government-verification calls in the MVP.  
**Consequences:** Simpler architecture and honest scope; future domains require independent design rather than minor extension.  
**Alternatives:** Placeholder payment/verification integrations presented as operational.

### ADR-015: Use SQLAlchemy 2.0 async with asyncpg, GeoAlchemy2 and Alembic

**Status:** Proposed  
**Context:** FastAPI is async; hiring needs explicit transactions and row-level locking; PostGIS columns must be first-class.  
**Decision:** SQLAlchemy 2.0 typed ORM in async mode over asyncpg, GeoAlchemy2 for `geography` columns, Alembic for migrations. Hand-written SQL (`text()`) is allowed for the candidate query and reservation update where clarity or performance needs it.  
**Consequences:** One well-documented stack; async session discipline (no lazy loading across awaits: use `selectinload` or explicit queries).  
**Alternatives:** SQLModel (thinner docs for advanced locking); raw asyncpg (more boilerplate); Django ORM (different framework).

### ADR-016: Implement the outbox as a PostgreSQL job table with SKIP LOCKED

**Status:** Proposed  
**Context:** ADR-004 requires reliable async side effects without a broker. The team needs the smallest moving parts.  
**Decision:** `background_jobs` table written in the business transaction; worker claims with `FOR UPDATE SKIP LOCKED`; leases, backoff, DEAD state and replay as in 10.8; scheduler leadership via advisory lock.  
**Consequences:** No Redis/Celery; queue state is inspectable with SQL; throughput ceiling far above MVP needs; table needs periodic purge.  
**Alternatives:** Celery + Redis; RQ; Dramatiq; FastAPI `BackgroundTasks` (lost on crash, not acceptable for QAS-03).

### ADR-017: UUIDv7 identifiers and integer paise for money

**Status:** Proposed  
**Context:** Public IDs must be non-sequential (IDOR resistance, spec §13.1). Money must be exact.  
**Decision:** UUIDv7 generated in the app; amounts as `BIGINT` paise with `INR`; API uses `amount_paise`.  
**Consequences:** Time-ordered IDs index well; clients must convert paise ↔ rupees for display and input.  
**Alternatives:** UUIDv4 (random index inserts); `NUMERIC(12,2)` rupees (also exact, but mixing decimal handling across Python/JS is error-prone).

### ADR-018: Instant dispatch assigns the first of the top five to accept

**Status:** Proposed (pending confirmation, Appendix A-01)  
**Context:** The report specifies first-accept dispatch; the spec specifies customer selection. Urgent work values speed.  
**Decision:** Offer to the top 5 ranked workers for 10 minutes; first acceptance creates a `CONFIRMED` assignment via the atomic reservation; one radius widening (×1.5); then fall back to the ranked list and customer selection.  
**Consequences:** Fast fills; requires race-safe acceptance (13.7) and clear UI copy that accepting means being hired.  
**Alternatives:** Customer selection only; timed auto-select of the highest-scoring respondent.

### ADR-019: Reserve openings at selection or acceptance, with confirmation deadlines

**Status:** Proposed  
**Context:** v0.1 §13.3 left the allocation point open and required it to prevent both overfilling and indefinite reservation.  
**Decision:** Reserve at selection/acceptance through a guarded `UPDATE`; pending reservations expire (15 min Instant, 48 h Project, 72 h Employment) and are released by a scheduled job.  
**Consequences:** Owners never see more people "selected" than openings; abandoned selections free up automatically.  
**Alternatives:** Reserve at confirmation (allows over-selection and disappointing confirmations); no expiry (openings locked forever).

### ADR-020: Local Whisper transcription with a pluggable field extractor

**Status:** Proposed (pending A-04)  
**Context:** Voice onboarding must work in Hindi/Hinglish, cost nothing to demo, and never auto-publish (ADR-009).  
**Decision:** `faster-whisper` `small` int8 in the worker's `voice` queue; `RuleBasedExtractor` by default; optional `LlmExtractor` behind `VoiceExtractor`; strict output schema; audio deleted after processing.  
**Consequences:** Free and private by default; slower on CPU; rule-based extraction covers common phrasing only, so the review screen is essential.  
**Alternatives:** Hosted STT + LLM from day one; browser Web Speech API (inconsistent Hindi support, sends audio to the browser vendor).

### ADR-021: Mock OTP sender in the MVP behind the OtpSender adapter

**Status:** Proposed (pending A-05)  
**Context:** The report lists OTP as mocked in the MVP; SMS in India requires DLT template registration and cost.  
**Decision:** Real challenge logic (hashing, expiry, attempts, rate limits) with a mock delivery channel; production start-up refuses the mock.  
**Consequences:** Demo needs no SMS account; phone verification badges in the demo are honest only if labelled as demo.  
**Alternatives:** Real SMS provider now; email OTP (does not fit the user base).

### ADR-022: Next.js App Router, Tailwind CSS and Motion for the responsive, animated UI

**Status:** Proposed  
**Context:** The brief requires a responsive frontend with animation; the report fixes Next.js, TypeScript and Tailwind.  
**Decision:** App Router with Client Components for authenticated areas; Tailwind mobile-first; Motion for animation with tokens and reduced-motion support (12.10); TanStack Query for server state.  
**Consequences:** Consistent motion language with little custom code; Motion adds bundle weight, so it is loaded only in client areas.  
**Alternatives:** CSS-only animation (harder for layout/exit animations); GSAP (heavier, imperative); a component kit like MUI (heavier, harder to make feel local and light).

### ADR-023: Access token in memory, refresh token in an HttpOnly path-scoped cookie

**Status:** Proposed  
**Context:** v0.1 §12.5 forbids long-lived bearer tokens in local storage; same-origin routing (ADR-012) allows cookies.  
**Decision:** 15-minute access JWT kept in memory and sent as a bearer header; refresh secret in `workly_rt` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/v1/auth`) with double-submit CSRF on refresh/sign-out; rotation with reuse detection.  
**Consequences:** XSS cannot read the refresh token; a page reload costs one refresh call.  
**Alternatives:** Cookie-only sessions for every request (needs CSRF on all mutations); tokens in `localStorage` (rejected).

### ADR-024: Docker Compose on a single host for local, demo and staging

**Status:** Proposed (pending A-06)  
**Context:** Two developers, a fixed demo date, and no budget requirement.  
**Decision:** One `docker-compose.yml` (Caddy, web, api, worker, db, MinIO) used locally and on a single VM for the public demo; managed services optional (23.12).  
**Consequences:** Identical environments, one command to start; single host is a single point of failure, accepted for a demo.  
**Alternatives:** Kubernetes (far too heavy); fully managed PaaS split across vendors (more accounts and configuration drift).

### ADR-025: Reputation prior of 4.0 with confidence m = 5

**Status:** Proposed (pending A-02)  
**Context:** The spec proposes prior 3.5; the report and its prototype test use 4.0. New workers must not be buried (SRCH-009).  
**Decision:** `prior = 4.0`, `m = 5`, stored in the match configuration (15.13).  
**Consequences:** Reproduces report Table 5.1; new workers start at 0.8 of the reputation component; tunable per config version during evaluation.  
**Alternatives:** 3.5 (more conservative toward new workers); platform-mean prior computed nightly (better statistically, harder to explain).

---

## 29. Architecture Review Checklist

### 29.1 Requirements alignment

- [ ] Every critical product journey maps to components and runtime flows.
- [ ] All three demand types use clear shared and specific rules.
- [ ] Quality requirements have measurable scenarios.
- [ ] Excluded capabilities are not hidden runtime dependencies.

### 29.2 Domain and data

- [ ] Each concept has one owning module.
- [ ] Position overfilling is prevented by executable invariants.
- [ ] Job/assignment terms are versioned.
- [ ] Review rights derive from completed assignments.
- [ ] Consent and mock verification states are explicit.
- [ ] Retention and deletion include media and derived data.
- [ ] Migrations and backfills are recoverable.

### 29.3 API and integrations

- [ ] Retry-sensitive commands are idempotent.
- [ ] Editable resources handle stale versions.
- [ ] Errors and correlation IDs are stable.
- [ ] Provider calls have timeouts, safe errors, and isolation.
- [ ] Provider output is schema validated.
- [ ] No external provider call occurs inside a core database transaction.

### 29.4 Security and privacy

- [ ] Object-level authorization tests exist.
- [ ] Admin permissions are separated and audited.
- [ ] Contact and exact location are participant protected.
- [ ] Public/owner/participant/admin projections are explicit.
- [ ] OTP/session replay and revocation are tested.
- [ ] Uploads and rendered text are treated as untrusted.
- [ ] Logs, traces, and analytics exclude sensitive payloads.
- [ ] Production test bypasses are impossible.

### 29.5 Reliability and performance

- [ ] Outbox and job handlers are idempotent.
- [ ] Queue failures are visible and replayable.
- [ ] Stale availability cannot qualify instant matches.
- [ ] Query plans are verified on realistic skewed data.
- [ ] Core flows degrade independently of voice/media/analytics failures.
- [ ] Backups have passed restore drills.
- [ ] Actual RTO/RPO and performance results are recorded.

### 29.6 Delivery and operations

- [ ] The tested artifact is the promoted artifact.
- [ ] Configuration and secrets are environment separated.
- [ ] Rollback and forward-recovery behavior is documented.
- [ ] Dashboards identify environment and freshness.
- [ ] Alerts have owners and runbooks.
- [ ] Demo reset/rehearsal succeeds without touching real user data.
- [ ] Documentation reflects actual deployed behavior.

### 29.7 Implementation readiness (before writing feature code)

- [ ] Open decisions A-01 to A-09 in Appendix A answered or explicitly accepted as defaults.
- [ ] `docker compose up` works on both developers' machines.
- [ ] CI runs lint, tests against PostGIS, and the OpenAPI drift check.
- [ ] First migration set reviewed against 14.9; seeds reproduce report Table 5.1.
- [ ] Module boundaries enforced by `import-linter`.
- [ ] Error envelope, correlation IDs and log redaction verified by tests.
- [ ] Motion tokens and responsive breakpoints agreed and implemented in the design system.
- [ ] Definition of done (25.13) adopted for every pull request.

### 29.8 Demo readiness (week 12)

- [ ] Demo reset completes in under 2 minutes and the smoke script passes.
- [ ] Every mock capability (OTP, identity verification) shows a visible "Demo" label.
- [ ] Voice demo works with the rule-based extractor and network disconnected.
- [ ] Instant dispatch scenario rehearsed on a phone-sized screen.
- [ ] Restore drill recorded in `docs/runbooks/restore-log.md`.
- [ ] Known limitations slide matches report §5.3.

---

## 30. Glossary

| Term | Definition |
|---|---|
| ADR | Architecture Decision Record: context, decision, consequences, and alternatives for a significant choice |
| API instance | A stateless running FastAPI web process serving REST requests |
| Application service | Coordinates a use case, authorization, domain rules, and transaction boundaries |
| Architectural driver | A requirement or constraint that materially shapes architecture |
| Assignment | Confirmed work relationship created after selection and required confirmation |
| Background worker | Same-code runtime processing persisted asynchronous jobs |
| Candidate retrieval | Database filtering that produces eligible workers/jobs before weighted scoring |
| Container | In this document, a deployable/runtime unit such as web, API, worker, or database; not only a Docker container |
| Domain event | A record that a meaningful committed business change occurred |
| Eventual consistency | A state in which derived/side-effect data converges after the authoritative transaction |
| Hard filter | Mandatory eligibility criterion applied before scoring |
| Idempotency | The property that retrying an operation does not create unintended duplicate effects |
| Match configuration | Versioned weights and parameters used to calculate rankings |
| Modular monolith | One deployable backend with explicit internal domain boundaries |
| Outbox | Transactionally persisted events awaiting asynchronous publication/processing |
| Position | A hireable trade requirement with one or more openings inside a job |
| Projection | A purpose-specific read representation or derived aggregate |
| Quality-attribute scenario | A measurable stimulus/response condition for performance, security, reliability, or another quality |
| RPO | Recovery Point Objective: maximum targeted data-loss window |
| RTO | Recovery Time Objective: targeted time to restore service |
| Strong consistency | Immediately authoritative transactional state for an operation |
| Trust boundary | A transition where identity, privilege, data sensitivity, or external control changes |
| Trust signal | Specific evidence/history state, not a universal guarantee |

### 30.1 Additional terms introduced in v0.2

| Term | Definition |
|---|---|
| Advisory lock | PostgreSQL session-level lock used to elect one scheduler leader among worker processes |
| Available soon | Worker whose scheduled working window starts within the next 2 hours; scores 0.6 on availability |
| Dispatch round | One batch of Instant offers to up to five top-ranked workers with a shared deadline |
| Display location | A worker's or job's point snapped to a ~500 m grid; the only point ever shown on maps |
| Double-submit CSRF | Protection where a cookie value must be echoed in a request header, proving the request came from Workly's own page |
| Lease | Time-limited claim a worker holds on a background job; expired leases are reclaimed after a crash |
| Motion | The React animation library (formerly Framer Motion) used for UI transitions |
| Paise | One hundredth of a rupee; all amounts are stored as integer paise |
| Presigned URL | Short-lived URL that lets the browser upload or download one storage object without credentials |
| Reservation (opening) | Atomic increment of a position's filled count at selection/acceptance, released if confirmation times out |
| `SKIP LOCKED` | PostgreSQL row-lock option that lets several workers claim different queued jobs without blocking each other |
| Smoothed rating | Bayesian average `(m × prior + n × avg) / (m + n)` used for ranking |
| UUIDv7 | Time-ordered UUID format; non-guessable but index-friendly |
| Unit of work | Object wrapping one database transaction for a use case; commits once at the end |

---

## Appendix A. Assumptions and Open Decisions Register

**Open decisions (A-01 to A-09)** need an answer from the team. Until then, the default is what this document designs for.

| ID | Decision | Default used in this document | If changed, update |
|---|---|---|---|
| A-01 | Instant dispatch: first-to-accept (report) or customer selects (spec)? | First of the top 5 to accept is assigned; customer selection as fallback (13.7) | 13.7, 13.9, 26.12, ADR-018, 12.8 dispatch screen |
| A-02 | Reputation prior: 4.0 (report) or 3.5 (spec)? | 4.0 with m = 5 | 15.8, 15.10, 15.13, ADR-025 |
| A-03 | Review dimensions: report's three per side or spec's longer lists? | Report's (quality, punctuality, behaviour / paid on time, fair treatment, safe workplace) + overall | 14.10, review forms |
| A-04 | Voice in MVP; speech-to-text and extractor choice | Keep voice; local `faster-whisper` `small`; rule-based extractor default, LLM optional | 3.3, 18.9–18.10, 20.9, ADR-020 |
| A-05 | OTP: mock or real SMS in MVP? | Mock sender behind adapter; real provider before real users | 18.11, 19.10, ADR-021 |
| A-06 | Hosting for the demo | Docker Compose locally; single VM with the same Compose file for a public URL | 23.8–23.12, ADR-024 |
| A-07 | Media storage | MinIO (S3-compatible), private bucket, presigned URLs | 18.9, 19.14, 23.8 |
| A-08 | Frontend libraries | Next.js App Router, Tailwind, Motion, TanStack Query, React Hook Form + Zod, next-intl, Leaflet/OSM, Radix primitives | 3.3, 12.6–12.15, ADR-022 |
| A-09 | Reuse of the existing frontend prototype code | Unknown; this document does not depend on it except for the Table 5.1 regression values | 5.3, 12.7 |

**Implementation assumptions (A-10 to A-30)** are engineering defaults the team can change without a product decision.

| ID | Assumption | Where |
|---|---|---|
| A-10 | Openings are reserved at selection/acceptance, not at confirmation | 13.8, ADR-019 |
| A-11 | Money stored and transported as integer paise | 14.9, 16.6, ADR-017 |
| A-12 | UUIDv7 identifiers generated in the application | 14.9, ADR-017 |
| A-13 | SQLAlchemy 2.0 async + asyncpg + GeoAlchemy2 + Alembic + Pydantic v2 | 3.3, ADR-015 |
| A-14 | Job queue and scheduler implemented in PostgreSQL (no Redis/Celery) | 10.7–10.8, ADR-016 |
| A-15 | No antivirus scan in MVP; image re-encoding as compensating control | 19.14 |
| A-16 | Observability via JSON logs + `api_request_stats` table + admin System page; Prometheus/Sentry optional | 24.9–24.11 |
| A-17 | Rate limits stored in PostgreSQL fixed windows | 19.11 |
| A-18 | Secondary-trade skill factor 0.8 | 15.8 |
| A-19 | "Available soon" = scheduled window starts within 2 hours | 15.8 |
| A-20 | Distance display rounding and ~500 m display grid | 20.11 |
| A-21 | Instant timings: 10-minute rounds, ×1.5 widening once, 2-hour job TTL | 13.7, 15.13 |
| A-22 | Confirmation windows: 15 min Instant (selection path), 48 h Project, 72 h Employment | 13.8 |
| A-23 | Review window 7 days, blind until both submit or window closes; completion auto-confirm after 72 h | 13.9, 17.9 |
| A-24 | Demo localities: Gurugram sectors and Rohtak, six trades | 2.5, 14.13 |
| A-25 | Single host, 2 API processes, 1 worker for MVP | 10.7, 21.9 |
| A-26 | Wage penalty proportional above budget, halved if negotiable; unknown expectation = 0.5 | 15.8 |
| A-27 | First super admin created via server CLI; OTP-only admin sign-in | 19.15 |
| A-28 | HS256 JWT, 15-minute access token in memory; refresh cookie scoped to `/api/v1/auth` | 19.10, ADR-023 |
| A-29 | Employment reviews unlock only when the engagement ends; no 30-day check-in review in MVP | 13.14 |
| A-30 | UI in English and Hindi (Devanagari); Hinglish handled as voice input | 2.5, 12.13 |

Other defaults stated inline: 14-day deletion grace period (13.12), 4-hour default available-now (17.9), 12-item portfolio limit (19.14), 1-year audit retention (14.12).

## Appendix B. Source Reconciliation

Where the project report, the product spec and v0.1 of this document differ, this is what v0.2 follows.

| Topic | Report (Oct 2026) | Product spec | v0.2 follows | Reason |
|---|---|---|---|---|
| Instant hiring | Top 5 notified; first to accept assigned; widen radius once; fall back to ranked list | Workers respond; customer selects; worker confirms | Report, with spec flow as fallback (A-01) | Report describes the built prototype and its evaluation measure |
| Reputation prior | 4.0, m = 5 | 3.5, m = 5 | Report (A-02) | Reproduces Table 5.1 |
| Sub-score definitions | Concrete formulas (Table 4.1) | Qualitative guidance | Report formulas, extended with spec guidance (primary vs secondary trade, negotiable wage) | Spec guidance is compatible and adds detail |
| Score scale | Sub-scores 0–1, weights 30/25/… | Components 0–100, weights 0.30/0.25/… | Both (equivalent) | Same result |
| Instant availability filter | "Not busy" (available now or soon both ranked) | "Current availability for instant work" hard filter | Report: now or soon eligible; busy excluded | Matches Table 5.1 (Amit "available soon" is ranked) |
| Review dimensions | Employer rates quality, punctuality, behaviour; worker rates paid on time, fair treatment, safety | Longer lists incl. communication, clarity | Report + overall score (A-03) | Simpler forms, matches prototype |
| OTP | Mock in MVP | Real where configured, safe test mode outside production | Mock adapter; production refuses mock (A-05) | Both satisfied |
| Notifications | No SMS/WhatsApp notifications in this phase | In-app; SMS only for OTP | In-app only | Consistent |
| Trust badges | Six badges: phone, identity, address, skill, work history, background; verified/pending/not done | Six levels with richer states | Spec states (adds expired/revoked/rejected) | Superset of report |
| Data access logging | "Every view or change of personal data is logged" | Audit privileged actions and sensitive access | Audit admin actions, contact reveals, phone lookups, exports; not every ordinary read | Logging every read would create a large secondary PII store (v0.1 §19.9) |
| Maps | Leaflet + OpenStreetMap | Not specified | Leaflet + OSM | Report |
| Frontend tests | Vitest | Not specified | Vitest + Playwright | Report + E2E need |
| Architecture shape | Three layers (presentation, application, data) | Modular monolith | Modular monolith whose modules sit across the report's three layers | Compatible: v0.1 §9.1 is the same layering |

## Appendix C. Endpoint Catalogue

Base path `/api/v1`. **Auth**: P = public, U = any signed-in user, W = worker capability, D = demand capability, A(perm) = admin permission. **I** = `Idempotency-Key` required. **RL** = rate limiter from 19.11. **RA** = recent authentication required. Owner/participant checks are always applied in the use case in addition to the listed auth.

| Method | Path | Auth | I | RL | Notes |
|---|---|---|---|---|---|
| POST | `/auth/otp/request` | P | | `otp_request_*` | Generic 202 |
| POST | `/auth/otp/verify` | P | | `otp_verify` | Sets cookies |
| POST | `/auth/refresh` | cookie + CSRF | | `refresh` | Rotation |
| POST | `/auth/sign-out` | cookie + CSRF | | | Revokes session |
| GET/PATCH | `/me` | U | | | Name, locale |
| POST | `/me/capabilities/{capability}` (`worker` or `demand`) | U | ✓ | | Adds capability (spec path `/me/roles/*`) |
| GET | `/me/sessions` | U | | | |
| DELETE | `/me/sessions/{id}` | U | | | |
| POST | `/me/deletion-requests` | U, RA | ✓ | | 13.12 |
| GET | `/catalog/trades`, `/catalog/skills`, `/catalog/localities?q=` | P | | | Cached 5 min |
| GET/PUT/PATCH | `/worker/profile` | W | | | Version on PATCH |
| POST | `/worker/profile/publish`, `/pause`, `/resume` | W | ✓ | | Consent check on publish |
| GET | `/worker/profile/preview` | W | | | `PublicWorkerProfile` |
| PUT | `/worker/availability` | W | | | Schedules expiry job |
| PUT | `/worker/unavailable-ranges` | W | | | Future ranges |
| GET/POST | `/worker/portfolio` | W | POST ✓ | `upload` | |
| DELETE | `/worker/portfolio/{id}` | W | | | |
| POST | `/media/uploads` | U | ✓ | `upload` | Presigned PUT |
| POST | `/media/{id}/finalize` | U (owner) | ✓ | | Starts processing |
| POST | `/worker/voice-extractions` | W | ✓ | `voice_extraction` | Requires `VOICE_PROCESSING` consent |
| GET | `/worker/voice-extractions/{id}` | W (owner) | | | Poll |
| POST | `/worker/voice-extractions/{id}/abandon` | W (owner) | | | Deletes audio |
| GET | `/workers/search` | D | | `search` | 15.9 |
| GET | `/workers/{id}` | U | | `search` | Public or participant projection |
| GET | `/jobs` | W (feed) / D (`owner=me`) | | `search` | 15.12 |
| POST | `/jobs` | D | ✓ | `job_create` | Draft |
| GET/PATCH | `/jobs/{id}` | U / D (owner) | | | Projection by relation; PATCH creates revision when material |
| POST | `/jobs/{id}/publish` | D (owner) | ✓ | `job_create` | Instant starts dispatch |
| POST | `/jobs/{id}/close`, `/cancel`, `/repost` | D (owner) | ✓ | | |
| GET | `/jobs/{id}/dispatch` | D (owner) | | | Round status for radar UI |
| GET | `/jobs/{id}/applications` | D (owner) | | | Ranked, grouped by position |
| POST | `/matching/preview` | D | | `search` | Eligible count for a draft |
| GET | `/matching/explanations/{matchEventId}/{workerId}` | D (requester) | | | |
| POST | `/positions/{id}/applications` | W | ✓ | `application_create` | |
| GET | `/applications?mine=true` | W | | | |
| POST | `/applications/{id}/withdraw` | W (owner) | ✓ | | |
| POST | `/applications/{id}/shortlist`, `/reject` | D (job owner) | ✓ | | |
| POST | `/applications/{id}/select` | D (job owner) | ✓ | | Reserves opening |
| POST | `/positions/{id}/offers` | D (job owner) | ✓ | `offer_create` | Invite |
| GET | `/offers` | W | | | Own offers |
| POST | `/offers/{id}/accept` | W (invitee) | ✓ | | Reserves opening; may return 409 |
| POST | `/offers/{id}/decline` | W (invitee) | ✓ | | |
| POST | `/offers/{id}/cancel` | D (sender) | ✓ | | |
| GET | `/assignments`, `/assignments/{id}` | U (participant) | | | |
| POST | `/assignments/{id}/confirm`, `/start`, `/completion`, `/completion/dispute`, `/cancel`, `/no-show` | U (participant) | ✓ | | Transition table 13.9 |
| GET | `/assignments/{id}/contact` | U (participant) | | `contact_reveal` | Audited |
| GET/PUT | `/assignments/{id}/review` | U (participant) | PUT ✓ | | One review |
| POST | `/reviews/{id}/response` | U (subject) | ✓ | | One response |
| GET | `/users/{id}/reviews?role=…` (`worker` or `demand`) | U | | | Published only |
| POST/DELETE | `/blocks/{userId}` | U | | | |
| POST | `/reports` | U | ✓ | `report_create` | |
| GET | `/reports` | U | | | Own reports, safe status |
| GET | `/notifications` | U | | | Cursor paginated |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | U | | | |
| GET/PATCH | `/notification-preferences` | U | | | |
| GET/POST | `/privacy/consents` | U | | | Append-only |
| POST | `/privacy/requests` | U, RA | ✓ | `export` | Export/correction/deletion |
| GET | `/privacy/requests` | U | | | |
| POST | `/verification/{kind}/start` | U | ✓ | | Mock flow; `MOCK_VERIFICATION_DEMO` consent |
| GET | `/admin/users` | A(`users.read`) | | | |
| POST/DELETE | `/admin/users/{id}/suspension` | A(`users.suspend`) | ✓ | | Reason required |
| POST | `/admin/users/{id}/sessions/revoke` | A(`users.revoke_sessions`) | ✓ | | |
| GET | `/admin/jobs` | A(`jobs.moderate`) | | | |
| POST/DELETE | `/admin/jobs/{id}/suspension` | A(`jobs.moderate`) | ✓ | | |
| GET | `/admin/verification-records` | A(`verification.review`) | | | |
| POST | `/admin/verification-records/{id}/decision` | A(`verification.review`) | ✓ | | Mock only |
| GET | `/admin/reports`, `/admin/reports/{id}` | A(`reports.read`) | | | |
| POST | `/admin/reports/{id}/assignment`, `/notes`, `/resolution` | A(`reports.resolve`) | ✓ | | |
| GET | `/admin/reviews` | A(`reviews.moderate`) | | | |
| POST | `/admin/reviews/{id}/moderation` | A(`reviews.moderate`) | ✓ | | Hide/restore/remove |
| POST | `/admin/portfolio/{id}/moderation` | A(`portfolio.moderate`) | ✓ | | |
| GET | `/admin/metrics/overview`, `/admin/metrics/funnel` | A(`analytics.read`) | | | |
| GET | `/admin/metrics/export.csv` | A(`analytics.export`) | | `export` | Aggregates only |
| GET | `/admin/audit-logs` | A(`audit.read`) | | | |
| GET | `/admin/system/overview`, `/admin/system/jobs` | A(`system.read`) | | | |
| POST | `/admin/system/jobs/{id}/replay` | A(`system.replay_jobs`) | ✓ | | Audited |
| GET/POST | `/admin/match-configs`, `/admin/match-configs/{version}/activate` | A(`match_config.manage`) | POST ✓ | | Audited |
| GET/POST/DELETE | `/admin/roles` | A(`roles.manage`), RA | ✓ | | Super admin |
| POST | `/admin/demo/reset` | A(`demo.reset`) | ✓ | | Non-production only |
| GET | `/health/live`, `/health/ready` | P | | | |
| GET | `/health/dependencies` | A(`system.read`) | | | |

Spec differences: `/me/roles/*` is renamed `/me/capabilities/*` so marketplace capabilities are not confused with admin roles (spec §5.1); the rest of the spec §14 endpoints are kept, with additions for dispatch, media, catalogue, voice abandon, blocks, mock verification start, and admin system/config.

---

## Draft Completion Notes

Before accepting this architecture baseline, the team should:

1. Validate module and transaction boundaries against the implemented API contracts.
2. Confirm provider choices, limits, and data-processing terms.
3. Benchmark PostGIS retrieval and scoring using realistic local data skew.
4. Prove final-opening concurrency and outbox idempotency with integration tests.
5. Review privacy projections and admin permissions with product/security stakeholders.
6. Run backup restoration and investor-demo recovery rehearsals.
7. Convert proposed ADRs to accepted/rejected decisions and record any changes.
8. Update this document whenever deployed behavior diverges from the design.

**End of draft system architecture document.**
