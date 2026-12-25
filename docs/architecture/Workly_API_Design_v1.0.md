# Workly API Design Document

| Item | Value |
|---|---|
| Document | Workly API Design |
| Version | 1.0 (first full draft) |
| Date | 2 December 2026 |
| Companion of | `Workly_System_Architecture_Document_v0.2.md` (called **SAD** below) and `Workly_Database_Design_v1.0.md` (called **DB** below) |
| Other sources | *Workly Project-II Report* (called **Report**); the product spec `Workly_Comprehensive_Documentation.md` (called **Spec**) through the requirement IDs the SAD and DB documents already quote |
| API style | REST + explicit workflow actions, JSON, `/api/v1`, FastAPI 0.11x on Python 3.12, Pydantic v2 |
| Stores behind the API | PostgreSQL 16 + PostGIS 3.4 (system of record), MongoDB 8.0 (notifications, notification preferences, voice extractions, match telemetry, analytics, API stats) |
| Status | Draft for team review. Nothing here changes a product decision in the SAD; every addition is labelled |

---

## Table of Contents

1. [Purpose and how to read this document](#1-purpose-and-how-to-read-this-document)
2. [Decisions made in this document](#2-decisions-made-in-this-document)
3. [General conventions](#3-general-conventions)
4. [Authentication and session flow](#4-authentication-and-session-flow)
5. [Authorization model](#5-authorization-model)
6. [Error format and error codes](#6-error-format-and-error-codes)
7. [Rate limits](#7-rate-limits)
8. [Shared schemas](#8-shared-schemas)
9. [Endpoint catalogue (summary table)](#9-endpoint-catalogue-summary-table)
10. [Identity and account endpoints](#10-identity-and-account-endpoints)
11. [Catalogue endpoints](#11-catalogue-endpoints)
12. [Media endpoints](#12-media-endpoints)
13. [Worker profile, availability and portfolio endpoints](#13-worker-profile-availability-and-portfolio-endpoints)
14. [Voice onboarding endpoints](#14-voice-onboarding-endpoints)
15. [Demand profile endpoints](#15-demand-profile-endpoints)
16. [Job endpoints](#16-job-endpoints)
17. [Search and matching endpoints](#17-search-and-matching-endpoints)
18. [Hiring endpoints: applications, offers, assignments](#18-hiring-endpoints-applications-offers-assignments)
19. [Review endpoints](#19-review-endpoints)
20. [Verification endpoints](#20-verification-endpoints)
21. [Safety endpoints: blocks and reports](#21-safety-endpoints-blocks-and-reports)
22. [Notification endpoints](#22-notification-endpoints)
23. [Privacy endpoints](#23-privacy-endpoints)
24. [Analytics beacon endpoint](#24-analytics-beacon-endpoint)
25. [Admin endpoints](#25-admin-endpoints)
26. [Health endpoints](#26-health-endpoints)
27. [Asynchronous results the client polls for](#27-asynchronous-results-the-client-polls-for)
28. [Versioning, OpenAPI and client generation](#28-versioning-openapi-and-client-generation)
29. [FastAPI implementation guide](#29-fastapi-implementation-guide)
30. [Testing the API contract](#30-testing-the-api-contract)
31. [Traceability: endpoints to requirements and storage](#31-traceability-endpoints-to-requirements-and-storage)
32. [Changes this document requires in the SAD and DB documents](#32-changes-this-document-requires-in-the-sad-and-db-documents)
33. [Assumptions and open questions](#33-assumptions-and-open-questions)

---

## 1. Purpose and how to read this document

This document is the contract between the Next.js frontend and the FastAPI backend. A backend developer should be able to write every router, request model and response projection from it, and a frontend developer should be able to build every screen against it before the backend exists (using the examples as mock data).

It starts from SAD §16 (API architecture) and SAD Appendix C (endpoint catalogue), fills in request and response bodies, validation, errors and limits for every endpoint, and adds the endpoints that the DB document's new tables and collections need (for example `worker_work_history`, `job_media`, `notification_preferences`, voice confirmation).

**Reading order**

- Everyone: §2 (decisions), §3 (conventions), §6 (errors).
- Backend: §4–§8, then the module section you are building (§10–§26), then §29.
- Frontend: §3, §4.3 (client session behaviour), §6, §8, then the endpoints behind your screen (SAD §12.8 route map lists them).
- Reviewers and testers: §31 (traceability) and §33 (assumptions).

**Labels used in this document**

| Label | Meaning |
|---|---|
| **[SAD x.y]** | The rule comes from that section of the architecture document |
| **[DB x.y]** | The rule comes from that section of the database design |
| **[NEW]** | Added by this document. Every one is listed in §32 so the SAD can be updated |
| **[API-Dnn]** | A decision made in §2 |
| **[API-Ann]** | An assumption listed in §33 for the team to confirm or change |
| **[A-nn]** | An existing SAD assumption (SAD Appendix A) |

**How each endpoint is described**

Every endpoint in §10–§26 uses the same layout:

```text
### METHOD /path
One-line purpose.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |

Request   — Pydantic model (fields, types, limits)
Response  — status code + Pydantic model and a JSON example
Rules     — validation and business rules, in the order the server checks them
Errors    — every error code this endpoint can return besides the common ones in §6.4
```

Column meanings: **Auth** uses the SAD Appendix C codes (P public, U signed-in user, W worker capability, D demand capability, A(`perm`) admin permission). **Idempotency** ✓ means the `Idempotency-Key` header is required. **Rate limit** names the limiter in §7. **Recent auth** ✓ means the session must have verified an OTP in the last 10 minutes (§4.6). **Requirements** are Spec §7 IDs. **Reads / writes** name PostgreSQL tables (plain) and MongoDB collections (marked *(Mongo)*).

---

## 2. Decisions made in this document

| ID | Decision | Why |
|---|---|---|
| API-D01 | JSON field names are `snake_case` in requests and responses, matching the database and Pydantic. The frontend uses the generated types as they are (no camelCase conversion layer). | One naming scheme end to end; the generated `schema.d.ts` (SAD §16.9) stays a direct copy of the backend models. No conversion code to maintain. |
| API-D02 | The version-conflict error code is **`STALE_VERSION`** everywhere. The DB document's `VERSION_CONFLICT` is renamed to it. | SAD §16.8 owns the public error codes; DB §4.2 and §6.2 used a different name for the same thing. |
| API-D03 | The state-transition error code is **`INVALID_STATE_TRANSITION`** (SAD §16.8). The shorter `INVALID_STATE` in the SAD §11.13 docstring example is a typo to be fixed. | One code per meaning. |
| API-D04 | Path parameters that identify a **worker** use the worker's **user ID** (`/workers/{user_id}`), not the `worker_profiles.id`. | Offers, applications, assignments, reviews, blocks and `match_events.results[].subject_id` all reference `users.id`. Using one ID for a person everywhere avoids a lookup table in the frontend. `worker_profiles.id` stays internal. |
| API-D05 | Notification preferences live at **`GET/PUT /me/notification-preferences`** (as in DB §6.2). SAD Appendix C's `GET/PATCH /notification-preferences` is replaced. | The document is small and always written whole, so `PUT` with `expected_version` is simpler than `PATCH`. Keeping it under `/me` groups all "my settings" endpoints. |
| API-D06 | Adding the `demand` capability **creates the `demand_profiles` row** in the same transaction (display name copied from `users.display_name`, `account_kind = HOUSEHOLD` unless given). `PUT /demand/profile` edits it. | A household user can post a job straight after choosing "I want to hire", without a separate profile form (Report §4.2 phase 2). |
| API-D07 | Job photos are set through the job body (`media_ids`, max 4) on `POST /jobs` and `PATCH /jobs/{id}`, not through a separate endpoint. | Fewer endpoints; photos are edited on the same form as the job (JOB-012). The server writes `job_media` rows. |
| API-D08 | Completion uses three explicit actions: `POST /assignments/{id}/completion` (first participant marks finished), `POST /assignments/{id}/completion/confirm` **[NEW]** (the other participant agrees) and `POST /assignments/{id}/completion/dispute`. | SAD Appendix C used one `/completion` route for both "mark" and "confirm". Separate routes make `allowed_actions` and the error cases unambiguous. |
| API-D09 | Re-authentication for sensitive actions uses the normal OTP endpoints with `purpose: "REAUTH"`. The phone number is taken from the signed-in account, never from the body. | Reuses one tested flow; `otp_challenges.purpose` already has `REAUTH` (DB §5.2). |
| API-D10 | Every list response is `{ "items": [...], "next_cursor": "…" \| null }`. No total counts on marketplace lists. Admin lists may add `"total_estimate"`. | Totals on large filtered lists are expensive and leak marketplace size; cursor pagination is SAD §16.6. |
| API-D11 | Every resource that has workflow actions returns `allowed_actions: [...]`, computed by the server from state, role and time. The UI shows a button only when its action is listed. | SAD §12.3 (server-driven workflow actions). Keeps state-machine rules in one place. |
| API-D12 | Media URLs inside responses are **short-lived presigned GET URLs** (15 minutes) generated per response, never permanent links. | Private bucket (A-07); moderation can hide an image immediately. |
| API-D13 | Unknown query parameters and unknown body fields are rejected with `400 MALFORMED_REQUEST` (`extra="forbid"`). | SAD §16.6 and §11.12 step 9; stops mass assignment (SAD §16.4). |
| API-D14 | The API never returns `phone_e164`, exact coordinates or `address_line` except through the specific projections listed in SAD §20.10 and the `/contact` action. A snapshot test enforces this (QAS-05). | SAD §20.3–§20.11. |

---

## 3. General conventions

### 3.1 Base URL and routing

| Environment | Base URL | Notes |
|---|---|---|
| Local | `http://localhost/api/v1` (through Caddy) or `http://localhost:8000/api/v1` (API directly) | Swagger UI at `/api/v1/docs` |
| Demo / staging | `https://<demo-host>/api/v1` | Same origin as the web app (SAD §10.3, ADR-012); Swagger UI on |
| Production | `https://<host>/api/v1` | Swagger UI off (SAD §16.9) |

Same-origin routing means the browser never makes a cross-origin API call, so CORS is disabled in staging and production. In local development the API allows `http://localhost:3000` only.

### 3.2 Request format

| Rule | Value |
|---|---|
| Content type for bodies | `application/json; charset=utf-8`. Anything else → `415 UNSUPPORTED_MEDIA_TYPE`. File bytes never pass through the API: they go straight to MinIO with a presigned URL (§12) |
| Maximum body size | 1 MB for JSON (SAD §11.12) → `413 PAYLOAD_TOO_LARGE` |
| Unknown fields | Rejected, `400 MALFORMED_REQUEST` [API-D13] |
| Strings | Trimmed of leading/trailing whitespace by the server before validation. Empty string after trimming is treated as "not given" for optional fields and as an error for required ones |
| Free text | Unicode NFC-normalised; control characters except `\n` rejected; HTML is not interpreted (the client renders text, not HTML) |
| Booleans in query strings | `true` / `false` only |
| Arrays in query strings | Repeated parameter: `?status=OPEN&status=FILLED` |

### 3.3 Data types on the wire

| Type | Wire format | Example | Rule source |
|---|---|---|---|
| ID | UUIDv7 string, lower case | `"0193a4b2-6f00-7a10-b0c2-9d8e7f6a5b41"` | SAD ADR-017, DB §4.1 |
| Timestamp | UTC ISO 8601 with `Z`, millisecond precision optional | `"2026-12-07T03:30:00Z"` | SAD §16.6 |
| Local time of day | `"HH:MM"` 24-hour, IST, used only in weekly schedules and quiet hours | `"09:00"` | DB §5.5.2 |
| Date | `"YYYY-MM-DD"` | `"2026-12-07"` | |
| Money | Object `Money` (§8.1): integer paise, currency, unit | `{"amount_paise": 90000, "currency": "INR", "unit": "DAY"}` | SAD §16.6, A-11 |
| Distance | Number in km, already rounded for display (SAD §20.11) plus a label | `{"km": 2.0, "label": "2 km"}` | |
| Enum | Upper-case string code | `"INSTANT"` | DB §4.1 |
| Codes from the catalogue | Lower-case snake code | `"plumber"`, `"pipe_repair"` | DB §5.3 |
| Locale | `"en"` or `"hi"` | | A-30 |

**Omitted versus `null`** [SAD §16.6]: an omitted field means "not visible to you"; `null` means "visible but empty". Clients must not infer that something exists because a field is missing.

**Unknown enum values**: clients must show a neutral fallback for status values they do not know (SAD §16.5), because new states may be added within `v1`.

### 3.4 Headers

| Header | Direction | When | Meaning |
|---|---|---|---|
| `Authorization: Bearer <jwt>` | Request | Every authenticated call | Access token (§4) |
| `X-CSRF-Token` | Request | `POST /auth/refresh`, `POST /auth/sign-out` | Must equal the `workly_csrf` cookie (§4.4) |
| `Idempotency-Key` | Request | Endpoints marked ✓ in the Idempotency column | Client-generated UUID, 8–64 chars (§3.7) |
| `Accept-Language` | Request | Optional | `hi` or `en`; affects server-generated display text only (notification previews, reason texts). Error `message` stays English [SAD §16.6] |
| `X-Correlation-ID` | Both | Optional on request (ULID/UUID); always on response | Trace ID; also in every error body [SAD §11.12] |
| `Content-Type` | Both | Bodies | `application/json` |
| `Cache-Control` | Response | Always | `no-store` on authenticated responses; `public, max-age=300` on catalogue endpoints |
| `RateLimit-Remaining` | Response | Rate-limited endpoints | Requests left in the tightest window |
| `Retry-After` | Response | `429`, and `503` when known | Seconds to wait |
| `Location` | Response | `201 Created` | URL of the new resource |
| `Idempotent-Replayed: true` | Response | A stored response is being replayed (§3.7) **[NEW]** | Lets the client and logs tell a replay from a first execution |

### 3.5 Pagination

All unbounded lists use **cursor pagination** [SAD §16.6].

```http
GET /api/v1/notifications?limit=20&cursor=eyJrIjpbIjIwMjYtMTItMDJUMTA6NTA6MTIuNDAxWiIsIjAxOTNhNGIy..."
```

```json
{ "items": [ ... ], "next_cursor": "eyJrIjpb..." }
```

| Rule | Value |
|---|---|
| `limit` | 1–50, default 20. Over 50 → `400 MALFORMED_REQUEST` |
| `cursor` | Opaque string. Clients must not build or parse it |
| End of list | `next_cursor: null` |
| Stability | Each list has a fixed sort with a unique tiebreaker (the `id`), so no item is returned twice while paging |
| Filters | Must be identical on every page. The cursor stores a hash of the filters; a different filter with an old cursor → `400 INVALID_CURSOR` **[NEW]** |
| Cursor lifetime | 24 hours. Older → `400 INVALID_CURSOR`; client restarts from the first page |

**Cursor encoding (server side).** `base64url(json({"v":1, "k":[<sort key values of last item>], "f":<filters hash>, "t":<issued_at>}))`, signed with `HMAC-SHA256(CURSOR_KEY)` and the signature appended. Signing is cheap and stops callers from crafting cursors that skip filters. Authorization is still applied on every page, so a forged cursor could never reveal more data anyway.

**Ranked lists** (`GET /workers/search`, `GET /jobs` feed, `GET /jobs/{id}/applications`): the sort key is `(score DESC, distance_km ASC, id ASC)` and the cursor also carries `match_event_id` and `config_version`, so the next page re-runs retrieval with the same matching configuration [SAD §15.14]. A card may disappear between pages if its worker went offline, but no card appears twice (SRCH-012).

**Sort keys per list**

| List | Sort | Tiebreaker |
|---|---|---|
| Notifications | `created_at DESC` | `_id DESC` |
| Own applications, offers, assignments, reports, privacy requests | `created_at DESC` | `id DESC` |
| Jobs with `owner=me` | `created_at DESC` | `id DESC` |
| Reviews about a user | `published_at DESC` | `id DESC` |
| Admin queues (reports) | `priority DESC, created_at ASC` | `id ASC` |
| Admin lists (users, jobs, audit logs) | `created_at DESC` | `id DESC` |

### 3.6 Filtering

- Filters are named query parameters (`trade=plumber&radius_km=10&availability=NOW`) [SAD §16.6]. Each endpoint lists its filters and their limits.
- Unknown parameters → `400 MALFORMED_REQUEST` with `fields: {"<param>": "UNKNOWN_PARAMETER"}`.
- No free-form query language, no `sort=` parameter on marketplace lists (ranking is the product, SRCH-011 keeps sorting server-defined).

### 3.7 Idempotency

Required on every endpoint with ✓ in the Idempotency column (SAD Appendix C "I"). These are commands that create something or move a state machine, where a retried request after a network timeout must not do the work twice.

**Client rules** [SAD §12.11]

1. Generate one UUID per user action (one tap of "Apply"), not per HTTP attempt.
2. Reuse the same key when retrying that action.
3. Never reuse a key for a different action.

**Server algorithm** (`core/idempotency.py`, table `idempotency_records`, DB §5.12):

```text
1. Missing header on an endpoint that requires it      → 400 IDEMPOTENCY_KEY_REQUIRED [NEW]
2. Compute request_hash = SHA-256(method + route template + path params + canonical JSON body)
3. Look up (user_id, key):
   a. Not found → INSERT a row with response_status NULL ("in progress") inside the
      use-case transaction, run the use case, then UPDATE the row with status + body
      before COMMIT. The record and the business change commit together (DB D-10).
   b. Found, same operation and request_hash, response stored → replay the stored
      status and body, add header Idempotent-Replayed: true. No business code runs.
   c. Found, same hash, response_status NULL (another request with this key is
      still running)                                   → 409 IDEMPOTENCY_IN_PROGRESS [NEW]
                                                          with Retry-After: 1
   d. Found, different operation or request_hash       → 409 IDEMPOTENCY_KEY_REUSED
4. Records expire after 24 h (core.purge_idempotency, hourly).
```

What is stored and replayed: successful responses (2xx) and business conflicts that will not change on retry (`409`s, `422`s). Transient failures (`429`, `500`, `503`) are **not** stored, so the client can retry the same key after them. Because the record is written in the business transaction, a crash before commit leaves no record and the retry runs normally.

Idempotency keys are scoped per user. Unauthenticated endpoints (`/auth/otp/*`) do not use them; they rely on rate limits and challenge state instead.

### 3.8 Optimistic concurrency

Editable resources return a `version` integer [SAD §16.6, DB §4.2].

- `PATCH` and state-changing commands on these resources take `"expected_version"` in the body.
- The server updates with `WHERE id = :id AND version = :expected_version` and increments `version`.
- Zero rows updated → `409 STALE_VERSION` [API-D02]. The error body includes `fields.current_version` so the client can refetch and show "This changed while you were viewing it" [SAD §12.11].
- Resources with `version`: users (`/me`), worker profile, worker availability, demand profile, jobs, positions (internal), applications, assignments, reviews (moderation), verification records, reports, notification preferences (MongoDB).
- Commands where the client cannot sensibly know the version (for example `POST /offers/{id}/accept` from a notification) do not require `expected_version`; they rely on the state predicate instead (the transition only applies if the current state allows it).

### 3.9 Server-driven actions (`allowed_actions`)

Resources with workflows return `allowed_actions` [API-D11, SAD §12.3]. The server computes it from the current state, the caller's role on the resource, deadlines and consents. The values and the endpoint each one maps to:

| Resource | Action code | Endpoint |
|---|---|---|
| Job (owner) | `EDIT`, `PUBLISH`, `CLOSE`, `CANCEL`, `REPOST`, `VIEW_APPLICATIONS`, `VIEW_DISPATCH` | `PATCH /jobs/{id}`, `/publish`, `/close`, `/cancel`, `/repost`, `GET …/applications`, `GET …/dispatch` |
| Position (worker viewing a job) | `APPLY` | `POST /positions/{id}/applications` |
| Application (worker) | `WITHDRAW` | `POST /applications/{id}/withdraw` |
| Application (owner) | `SHORTLIST`, `REJECT`, `SELECT` | `/shortlist`, `/reject`, `/select` |
| Offer (worker) | `ACCEPT`, `DECLINE` | `/accept`, `/decline` |
| Offer (owner) | `CANCEL` | `/cancel` |
| Assignment (participant) | `CONFIRM`, `START`, `MARK_COMPLETE`, `CONFIRM_COMPLETION`, `DISPUTE_COMPLETION`, `CANCEL`, `REPORT_NO_SHOW`, `VIEW_CONTACT`, `REVIEW`, `INVITE_AGAIN`, `REPORT` | `/confirm`, `/start`, `/completion`, `/completion/confirm`, `/completion/dispute`, `/cancel`, `/no-show`, `GET /contact`, `PUT /review`, `POST /positions/{id}/offers` with `repeat_of_assignment_id`, `POST /reports` |
| Review (subject) | `RESPOND`, `REPORT` | `POST /reviews/{id}/response`, `POST /reports` |
| Worker profile (owner) | `PUBLISH`, `PAUSE`, `RESUME` | `/worker/profile/publish`, `/pause`, `/resume` |
| Voice extraction | `CONFIRM`, `ABANDON` | `/confirm`, `/abandon` |

The list is a hint for the UI. The server re-checks every rule when the action is called, so a stale `allowed_actions` can only lead to a clean `409`.

### 3.10 Response projections

The same table row is serialised differently for different viewers [SAD §20.3, §20.10, ADR-007]. Each projection is its own Pydantic model and FastAPI's `response_model` drops anything not declared.

| Projection | Who sees it | Defined in |
|---|---|---|
| `PublicWorkerProfile` | Any signed-in user (search, profile page) | §17.2 |
| `OwnerWorkerProfile` | The worker | §13.1 |
| `WorkerParticipantView` | Counterparty on a `CONFIRMED`+ assignment | §17.2 |
| `PublicDemandSummary` | Workers viewing a job or offer | §8.6 |
| `PublicJobSummary` | Workers in the feed | §16.1 |
| `WorkerJobDetail` | Worker opening a job | §16.3 |
| `OwnerJobDetail` | Job owner | §16.3 |
| `ParticipantJobDetail` | Worker with a `CONFIRMED`+ assignment (adds address and exact map point) | §16.3 |
| `AdminUserSummary`, `AdminUserDetail` | Admin with `users.read` | §25.2 |
| `RestrictedReportDetail` | Admin with `reports.read` | §25.7 |
| `OwnReportSummary` | Reporter (safe status only) | §21.3 |

### 3.11 Caching

- Authenticated responses: `Cache-Control: no-store` [SAD §16.6]. No ETags in the MVP.
- Catalogue endpoints (`/catalog/*`): `Cache-Control: public, max-age=300` and a weak `ETag`; the client may also cache for 10 minutes (SAD §12.11).
- Search results are never cached server-side, because available-now must be fresh (SAD §15.7).

### 3.12 Localisation

- Catalogue labels come in both languages (`label_en`, `label_hi`); the client picks.
- Match reasons, error codes, `allowed_actions` and notification templates are **codes**; the client translates them with `next-intl` (SAD §12.13).
- The server renders text only for notification previews (`Accept-Language` or `users.locale`) and the WhatsApp prefill text (sender's locale, SAD §18.12).

### 3.13 Status codes used

| Code | Used for |
|---|---|
| `200 OK` | Reads; commands that return the updated resource |
| `201 Created` | A new resource was created; body is the resource, `Location` header set |
| `202 Accepted` | Work continues asynchronously (OTP send, voice extraction, privacy export, deletion schedule) |
| `204 No Content` | Commands with nothing useful to return (mark notification read, unblock, sign-out) |
| `4xx` / `5xx` | See §6 |

---
## 4. Authentication and session flow

Workly has no passwords. Every user, including admins, signs in with a one-time code sent to their mobile number (AUTH-001, SAD §19.15). In the MVP the code is produced by a mock sender (A-05, SAD §18.11).

### 4.1 Tokens and cookies

| Item | Where it lives | Lifetime | Contents | Source |
|---|---|---|---|---|
| Access token | JavaScript memory only (never `localStorage`) | 15 min | HS256 JWT: `sub` (user ID), `sid` (session ID), `caps` (`["WORKER","DEMAND"]`), `adm` (`true` if the user holds any admin role, no role list), `iat`, `exp`, `jti`; header `kid` | SAD §19.10, ADR-023, A-28 |
| Refresh token | Cookie `workly_rt`, `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` | 30 days absolute, 7 days idle | `<sid>.<256-bit random secret>`; DB stores SHA-256 of the secret | SAD §19.10, DB §5.2 `auth_sessions` |
| CSRF token | Cookie `workly_csrf`, readable by JS, `Secure; SameSite=Lax; Path=/` | 30 days | Random 128-bit value; sent back as `X-CSRF-Token` on refresh and sign-out | SAD §19.10 |

Why the refresh cookie is path-scoped: the browser sends it only to `/api/v1/auth/*`, so no other endpoint can be driven by the cookie alone, and every other endpoint needs the bearer header, which a cross-site page cannot add. That is why only refresh and sign-out need the CSRF double-submit check.

In local development over plain HTTP the `Secure` flag is dropped (`COOKIE_SECURE=false`); the settings validator refuses this when `ENV=production`.

### 4.2 Sign-in sequence

```mermaid
sequenceDiagram
    actor U as User
    participant W as Web app
    participant A as API (identity)
    participant DB as PostgreSQL
    U->>W: Enter mobile number
    W->>A: POST /auth/otp/request {phone, purpose: SIGN_IN}
    A->>A: Normalise to E.164, rate-limit by phone hash and IP hash
    A->>DB: INSERT otp_challenges (code_hash, expires_at = now + 5 min)
    A->>A: OtpSender.send (mock: log + optional dev_code)
    A-->>W: 202 {challenge_id, expires_in_seconds, resend_after_seconds}
    U->>W: Enter 6-digit code
    W->>A: POST /auth/otp/verify {challenge_id, code}
    A->>DB: Lock challenge, check expiry/attempts, compare HMAC (constant time)
    A->>DB: Mark consumed; find or create users row; create auth_sessions row
    A-->>W: 200 {access_token, user} + Set-Cookie workly_rt, workly_csrf
    W->>W: Store token in memory; route by user.is_new / capabilities
```

After sign-in a new user must accept Terms and Privacy (`POST /privacy/consents` with `TERMS_PRIVACY`) before any other write; until then every endpoint except `/auth/*`, `GET /me`, `PATCH /me` and `/privacy/consents` returns `403 CONSENT_REQUIRED` with `fields.purpose = "TERMS_PRIVACY"` [SAD §20.9].

### 4.3 Client session behaviour

Copied from SAD §12.11 so this document is complete on its own:

1. On app start, call `POST /auth/refresh` once. `200` gives an access token; `401` means signed out.
2. Every request adds `Authorization: Bearer <token>`.
3. If the token expires within 60 s, refresh first. Concurrent requests share one in-flight refresh promise.
4. On `401 AUTH_EXPIRED`: refresh once, retry once. A second `401` clears the session and redirects to `/sign-in?next=…`.
5. On `401 SESSION_EXPIRED` or `SESSION_REVOKED` from refresh: clear the session, go to sign-in.
6. On `403 ACCOUNT_SUSPENDED`: clear the session and show the suspension page.

### 4.4 Refresh with rotation and reuse detection

`POST /auth/refresh` rotates the refresh secret on every call [SAD §13.13]:

| Case | Server action | Response |
|---|---|---|
| Secret matches `current_hash`, session active, not idle > 7 days, not past absolute expiry | `previous_hash ← current_hash`, `current_hash ← hash(new secret)`, `rotated_at`, `last_used_at ← now` | `200` + new access token + new `workly_rt` cookie |
| Secret matches `previous_hash` and `rotated_at` is within 10 s | Treat as a concurrent refresh from a second tab; return a new access token **without** rotating again | `200` (cookie unchanged) |
| Secret matches `previous_hash` after the 10 s grace | Token theft suspected: revoke the session (`revoked_reason = ROTATION_REUSE`), audit `security.refresh_reuse` | `401 SESSION_REVOKED` |
| Session revoked, expired, idle, or user suspended/deleted | Clear cookies | `401 SESSION_EXPIRED` or `SESSION_REVOKED` |
| `X-CSRF-Token` missing or not equal to the `workly_csrf` cookie | Nothing | `403 CSRF_FAILED` **[NEW]** |

### 4.5 Sign-out

`POST /auth/sign-out` revokes the current session (`revoked_reason = SIGN_OUT`), clears both cookies and returns `204`. Signing out of other devices uses `DELETE /me/sessions/{id}` or `POST /me/sessions/revoke-all` (§10).

### 4.6 Recent authentication (step-up)

Some actions need an OTP verified on this session within the last 10 minutes (`auth_sessions.recent_auth_at`, `RECENT_AUTH_SECONDS=600`) [SAD §19.10]:

| Action | Endpoint |
|---|---|
| Account deletion | `POST /me/deletion-requests` |
| Privacy export / correction / deletion request | `POST /privacy/requests` |
| Revoke all sessions | `POST /me/sessions/revoke-all` |
| Admin role grant / revoke | `POST /admin/roles`, `DELETE /admin/roles/{grant_id}` |
| Phone number change | Not in the MVP [API-A01] |

If the session is not recently authenticated the endpoint returns `403 RECENT_AUTH_REQUIRED`. The client then runs step-up [API-D09]:

```http
POST /api/v1/auth/otp/request
Authorization: Bearer eyJ…
{ "purpose": "REAUTH" }
```

The server sends a code to the account's own phone (the body must not contain `phone`) and returns a challenge. `POST /auth/otp/verify` with that challenge and a bearer token updates `recent_auth_at` on the current session and returns `200 { "recent_auth_until": "…" }` instead of creating a new session. The client then repeats the original request with the **same** `Idempotency-Key`.

### 4.7 Session-state checks on sensitive routes

Normal routes only verify the JWT (signature, `exp`, `kid`). Routes tagged `sensitive=True` also load the session row and the user's status in one indexed query, so a suspension or revocation takes effect immediately instead of after up to 15 minutes [SAD §19.10]. Sensitive routes:

- all `/admin/*` routes;
- `GET /assignments/{id}/contact`;
- every assignment state change (`/assignments/{id}/*` commands);
- `POST /me/deletion-requests`, `POST /privacy/requests`, `POST /me/sessions/revoke-all`;
- `POST /me/capabilities/{capability}`.

Every other write still checks `users.status` inside the use case before changing data (one primary-key read), so a suspended user cannot publish or apply even with a valid token.

### 4.8 FastAPI dependencies (code shape)

```python
# apps/api/app/modules/identity/deps.py
"""FastAPI dependencies for authentication and authorization (SAD §11.12 steps 7–8)."""

from typing import Annotated
from fastapi import Depends, Header, Request

bearer = HTTPBearer(auto_error=False)   # we raise our own AuthRequired, not FastAPI's 403


async def current_principal(
    request: Request,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> Principal:
    """Verify the access token and return the caller.

    Raises:
        AuthRequired(AUTH_REQUIRED): no bearer token.
        AuthRequired(AUTH_EXPIRED): token signature valid but `exp` passed.
        AuthRequired(AUTH_REQUIRED): bad signature or unknown `kid` (no detail, on purpose).
    """
    if creds is None:
        raise AuthRequired("AUTH_REQUIRED")
    claims = jwt_codec.decode(creds.credentials)          # checks kid, signature, exp
    principal = Principal.from_claims(claims)
    # Sensitive routes re-check the session row and user status (SAD §19.10).
    if getattr(request.scope.get("route"), "sensitive", False):
        await session_guard.ensure_active(principal)      # 401 SESSION_REVOKED / 403 ACCOUNT_SUSPENDED
    return principal


def require_capability(cap: Capability):
    """Coarse check: the caller holds WORKER or DEMAND. Object ownership is checked later, in the use case."""
    async def dep(p: Annotated[Principal, Depends(current_principal)]) -> Principal:
        if cap not in p.capabilities:
            raise Forbidden("FORBIDDEN", fields={"capability": cap.value})
        return p
    return dep


def require_permission(perm: Permission):
    """Admin check. Permissions are loaded from admin_role_grants on every call,
    never trusted from the token (SAD §19.10)."""
    async def dep(p: Annotated[Principal, Depends(current_principal)], uow: UoW) -> Principal:
        if not p.is_admin or perm not in await admin_permissions(uow, p.user_id):
            raise Forbidden("FORBIDDEN", fields={"permission": perm.value})
        return p
    return dep


def require_recent_auth(p: Annotated[Principal, Depends(current_principal)]) -> Principal:
    """Step-up check for deletion, exports, role changes (SAD §19.10)."""
    if not p.recent_auth_within(seconds=settings.RECENT_AUTH_SECONDS):
        raise Forbidden("RECENT_AUTH_REQUIRED")
    return p
```

---

## 5. Authorization model

Authorization happens in three layers. All three are needed; none is optional.

| Layer | Where | What it checks | Failure |
|---|---|---|---|
| 1. Coarse | Route dependency | Signed in; holds capability (`WORKER`/`DEMAND`) or admin permission | `401` / `403 FORBIDDEN` |
| 2. Object | Use case, inside the transaction | Caller owns the resource, or is a participant, or is the invitee, etc. | `404 <RESOURCE>_NOT_FOUND` (never `403`, so existence is not revealed) |
| 3. State and policy | Domain functions | State machine allows the transition; deadlines; consent; blocks; account status | `409`, `403 CONSENT_REQUIRED`, `403 USER_BLOCKED`, `403 ACCOUNT_SUSPENDED` |

### 5.1 Who may touch what (object rules)

| Resource | Read | Write / act |
|---|---|---|
| Own account, sessions, consents, privacy requests, notifications | Owner | Owner |
| Worker profile (owner projection) | Owner | Owner |
| Worker profile (public projection) | Any signed-in user, if `PUBLISHED` and user `ACTIVE`, and no block either way | n/a |
| Job (`DRAFT`) | Owner | Owner |
| Job (published) | Owner (full); workers (public/worker projection) while `OPEN`/`PARTIALLY_FILLED`, or if they have an application/offer/assignment on it; no block either way | Owner |
| Application | The applicant; the job owner | Applicant: withdraw. Owner: shortlist/reject/select |
| Offer | The invitee; the job owner | Invitee: accept/decline. Owner: cancel |
| Assignment | Its two participants | Participants, per the transition table (SAD §13.9) |
| Contact details | Participants, assignment in `CONFIRMED`, `IN_PROGRESS` or `COMPLETION_PENDING`, and the counterparty has `CONTACT_REVEAL` consent | n/a |
| Review | Published reviews: any signed-in user. Own submitted review: the reviewer | Reviewer: submit once. Subject: respond once |
| Report | Reporter sees safe status. Subject of a no-show/dispute report may add one statement | Admin (`reports.*`) |
| Admin resources | Admin with the listed permission | Same |

### 5.2 Blocks

A block in either direction (`blocks`, DB §5.10) means [SAD §15.8, SRCH-010]:

- the blocked user never appears in the other's search, feed, dispatch or applicant lists;
- profile and job detail reads return `404`;
- new applications, offers and selections between them return `403 USER_BLOCKED`;
- existing assignments continue (safety reports still work); contact reveal still follows assignment rules.

### 5.3 Admin permissions

The role → permission table is SAD §19.12, implemented as a static `ROLE_PERMISSIONS` map. Each admin endpoint in §25 names exactly one permission. Admin routes are all `sensitive=True` (§4.7) and every admin write records an `audit_logs` row in the same transaction (SAD §19.9, ADM-010).

### 5.4 Fields the client may never send

The server derives these and rejects them if present (`400 MALFORMED_REQUEST`, because the request models do not declare them) [SAD §16.4]: `owner_id`, `worker_user_id` on own resources, `reviewer_id`, `subject_id`, `role`, `status` (except where an admin decision names a target state), `is_mock`, `reviewer_id` on verification records, `filled_count`, `match_score`, `published_at`, `version` (only `expected_version` is accepted).

---

## 6. Error format and error codes

### 6.1 Envelope

Every non-2xx response has this body [SAD §16.7–§16.8]:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields are not valid.",
    "fields": {
      "positions[0].openings": "MUST_BE_1_FOR_INSTANT",
      "title": "TOO_SHORT"
    },
    "correlation_id": "01JZK3N7J3K7N6W8R4M8F4Q2E7"
  }
}
```

| Field | Type | Rule |
|---|---|---|
| `code` | string | Stable machine code from §6.3. Clients branch on this, never on `message` |
| `message` | string | English, for developers and logs. Never shown to users as-is; the UI translates by `code` |
| `fields` | object | Field path → field error code (§6.2). For non-field errors it may carry context (`purpose`, `dependency`, `current_version`, `capability`, `permission`). `{}` when empty |
| `correlation_id` | string | Same as the `X-Correlation-ID` header |

`500` responses carry only `code = INTERNAL_ERROR`, a generic message and the correlation ID. Stack traces go to logs only [SAD §11.15].

```python
# apps/api/app/core/schemas.py
class ErrorBody(BaseModel):
    """Machine-readable error (SAD §16.8). `message` is for developers; the UI translates `code`."""
    model_config = ConfigDict(extra="forbid")
    code: str = Field(examples=["POSITION_ALREADY_FILLED"])
    message: str
    fields: dict[str, str | int] = Field(default_factory=dict)
    correlation_id: str

class ErrorResponse(BaseModel):
    error: ErrorBody
```

### 6.2 Field paths and field error codes

**Paths** use dots for objects and `[i]` for list items: `positions[1].pay.amount_paise`, `weekly_schedule.mon[0]`. Query parameters use their name. A rule that spans several fields uses `"_"` as the path.

**Field error codes** (the value side of `fields`):

| Code | Meaning |
|---|---|
| `REQUIRED` | Missing or empty |
| `TOO_SHORT` / `TOO_LONG` | String length outside the limit |
| `TOO_SMALL` / `TOO_LARGE` | Number outside the range |
| `INVALID_FORMAT` | Wrong pattern (phone, UUID, `HH:MM`, code) |
| `INVALID_CHOICE` | Not an allowed enum or catalogue value |
| `UNKNOWN_TRADE` / `UNKNOWN_SKILL` / `UNKNOWN_LOCALITY` | Catalogue code or ID does not exist or is inactive |
| `SKILL_NOT_IN_TRADE` | Skill belongs to a different trade |
| `DUPLICATE` | Same value twice in a list |
| `MAX_ITEMS` | List or collection is full (portfolio 12, job photos 4, positions 10) |
| `OVERLAPS` | Time ranges overlap |
| `END_BEFORE_START` | Range or year order wrong |
| `IN_PAST` | Time must be in the future |
| `NOT_ALLOWED_FOR_TYPE` | Field not allowed for this demand type (e.g. `duration_days` on Instant) |
| `MUST_BE_1_FOR_INSTANT` | Instant job must have exactly one position with one opening |
| `PAY_UNIT_NOT_ALLOWED` | Instant: `DAY`/`JOB`/`HOUR`; Project: `DAY`/`JOB`; Employment: `MONTH` |
| `ONE_PRIMARY_REQUIRED` | Worker trades need exactly one primary |
| `MEDIA_NOT_READY` / `MEDIA_WRONG_KIND` / `MEDIA_NOT_OWNED` | Referenced media cannot be used |
| `DIMENSIONS_MISMATCH` | Review scores do not match the review direction (SAD §14.10) |
| `OWN_RESOURCE` | Cannot apply to / invite / review yourself |
| `UNKNOWN_PARAMETER` / `UNKNOWN_FIELD` | Not part of the contract |

### 6.3 Error code catalogue

SAD §16.8 codes, plus the codes this document adds (marked **[NEW]**).

| HTTP | Code | When | Client behaviour |
|---:|---|---|---|
| 400 | `MALFORMED_REQUEST` | Body not JSON; wrong types; unknown fields or parameters; `limit` > 50 | Fix the request (developer error) |
| 400 | `INVALID_CURSOR` **[NEW]** | Cursor tampered, expired (> 24 h) or used with different filters | Restart from page 1 |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` **[NEW]** | `Idempotency-Key` missing on an endpoint that requires it | Developer error |
| 401 | `AUTH_REQUIRED` | No token, or an invalid one | Sign in |
| 401 | `AUTH_EXPIRED` | Access token expired | Refresh once, retry once |
| 401 | `SESSION_EXPIRED` | Refresh failed: session expired or idle | Sign in |
| 401 | `SESSION_REVOKED` | Refresh failed: session revoked or reuse detected | Sign in |
| 401 | `OTP_INVALID` | Wrong code, expired challenge, consumed challenge, or attempts used up (one code for all, no detail) | Ask for the code again / request a new one |
| 403 | `FORBIDDEN` | Missing capability or admin permission (`fields.capability` / `fields.permission`) | Do not retry unchanged |
| 403 | `ACCOUNT_SUSPENDED` | Caller's account is suspended | Show suspension page |
| 403 | `ACCOUNT_DEACTIVATED` **[NEW]** | Caller deactivated the account; only reactivation, reads of own data and privacy endpoints work | Offer "Reactivate" |
| 403 | `RECENT_AUTH_REQUIRED` | Step-up needed (§4.6) | Run REAUTH, retry with same key |
| 403 | `CONSENT_REQUIRED` | Consent missing; `fields.purpose` names it | Show the consent notice |
| 403 | `USER_BLOCKED` | A block exists between the parties | Explain; do not retry |
| 403 | `CSRF_FAILED` **[NEW]** | Refresh or sign-out without a matching `X-CSRF-Token` | Reload the app |
| 404 | `NOT_FOUND` | Route or generic resource not found | |
| 404 | `<RESOURCE>_NOT_FOUND` | `USER_NOT_FOUND`, `WORKER_NOT_FOUND`, `JOB_NOT_FOUND`, `POSITION_NOT_FOUND`, `APPLICATION_NOT_FOUND`, `OFFER_NOT_FOUND`, `ASSIGNMENT_NOT_FOUND`, `REVIEW_NOT_FOUND`, `REPORT_NOT_FOUND`, `MEDIA_NOT_FOUND`, `EXTRACTION_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`, `SESSION_NOT_FOUND`, `REQUEST_NOT_FOUND`, `MATCH_EVENT_NOT_FOUND`, `MATCH_CONFIG_NOT_FOUND`, `ROLE_GRANT_NOT_FOUND`, `BACKGROUND_JOB_NOT_FOUND`. Also returned when the resource exists but the caller may not see it | Show "not available" |
| 409 | `STALE_VERSION` | `expected_version` mismatch; `fields.current_version` | Refetch, re-evaluate |
| 409 | `INVALID_STATE_TRANSITION` | Action not allowed in the current state; `fields.current_status` | Refetch |
| 409 | `POSITION_ALREADY_FILLED` | No opening left | Show "filled" |
| 409 | `JOB_NOT_OPEN` **[NEW]** | Apply/invite on a job that is closed, expired, cancelled, suspended or not yet published | Show job status |
| 409 | `OFFER_NO_LONGER_VALID` | Offer expired, cancelled, or worker no longer eligible | Show "no longer available" |
| 409 | `ALREADY_APPLIED` | Active application exists for this worker and position | Go to the application |
| 409 | `OFFER_ALREADY_SENT` **[NEW]** | Open offer already exists for this worker and position (`uq_open_offer`) | Go to the offer |
| 409 | `REVIEW_ALREADY_SUBMITTED` | One review per participant | |
| 409 | `REVIEW_WINDOW_CLOSED` | More than 7 days after completion | |
| 409 | `RESPONSE_ALREADY_SUBMITTED` **[NEW]** | One response per review (REV-010) | |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Same key, different request | Generate a new key (client bug) |
| 409 | `IDEMPOTENCY_IN_PROGRESS` **[NEW]** | Same key still being processed | Wait `Retry-After`, retry with same key |
| 409 | `ACTIVE_ASSIGNMENTS` | Deletion/deactivation/capability removal blocked; `fields.assignment_ids` (comma-separated) | Finish or cancel them first |
| 409 | `DELETION_ALREADY_SCHEDULED` **[NEW]** | An open deletion request exists (`uq_open_deletion`) | Show its date |
| 409 | `MEDIA_NOT_READY` **[NEW]** | Media still processing or rejected when attached | Wait / re-upload |
| 409 | `LAST_SUPER_ADMIN` **[NEW]** | Revoking the only active `SUPER_ADMIN` | |
| 409 | `MATCH_CONFIG_ACTIVE` **[NEW]** | Activating a configuration that is already active | |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 1 MB; declared upload size over the kind's limit | |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request `Content-Type` not JSON; upload content type not allowed for the kind | |
| 422 | `VALIDATION_FAILED` | Semantic field errors; `fields` lists them | Map onto form inputs |
| 422 | `PROFILE_INCOMPLETE` | Publish with missing required fields; `fields` lists them (PROF-003) | Show checklist |
| 422 | `JOB_INCOMPLETE` **[NEW]** | Job publish with missing or invalid fields; `fields` lists them (JOB-002) | Show checklist |
| 429 | `RATE_LIMITED` | Limit exceeded; `Retry-After` set; `fields.limiter` names it | Wait |
| 500 | `INTERNAL_ERROR` | Unexpected failure | Retry only with the same idempotency key; show correlation ID |
| 503 | `DEPENDENCY_UNAVAILABLE` | A dependency is down; `fields.dependency` = `otp`, `storage`, `mongo`, `voice` | Retry later or use the fallback the endpoint documents |
| 503 | `SERVICE_OVERLOADED` **[NEW]** | Backpressure: voice queue too deep, DB pool exhausted (SAD §21.7) | Retry after `Retry-After` |

### 6.4 Errors every endpoint may return

These are not repeated in each endpoint's "Errors" list:

- `400 MALFORMED_REQUEST`, `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`, `500 INTERNAL_ERROR`, `503 SERVICE_OVERLOADED`.
- Authenticated endpoints: `401 AUTH_REQUIRED`, `401 AUTH_EXPIRED`, `403 ACCOUNT_SUSPENDED`, `403 CONSENT_REQUIRED` (`TERMS_PRIVACY`, §4.2).
- Capability or permission endpoints: `403 FORBIDDEN`.
- Idempotent endpoints: `400 IDEMPOTENCY_KEY_REQUIRED`, `409 IDEMPOTENCY_KEY_REUSED`, `409 IDEMPOTENCY_IN_PROGRESS`.
- Rate-limited endpoints: `429 RATE_LIMITED`.
- Endpoints taking `expected_version`: `409 STALE_VERSION`.
- Endpoints with a path ID: the matching `404 <RESOURCE>_NOT_FOUND`.

### 6.5 Mapping Pydantic errors

FastAPI's default `422` with a list of `loc/msg/type` is replaced by one handler so the client sees one envelope:

```python
# apps/api/app/core/errors.py
@app.exception_handler(RequestValidationError)
async def on_request_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Turn Pydantic errors into the Workly envelope.

    Shape problems (wrong type, unknown field, not JSON) -> 400 MALFORMED_REQUEST.
    Value problems (too short, out of range, bad pattern)  -> 422 VALIDATION_FAILED.
    """
    shape_types = {"json_invalid", "model_type", "dict_type", "list_type", "extra_forbidden",
                   "missing_argument", "string_type", "int_type", "bool_type", "uuid_type"}
    fields = {_path(e["loc"]): _field_code(e) for e in exc.errors()}
    is_shape = any(e["type"] in shape_types for e in exc.errors())
    status, code = (400, "MALFORMED_REQUEST") if is_shape else (422, "VALIDATION_FAILED")
    return error_response(status, code, "Request is not valid.", fields)
```

`_field_code` maps Pydantic types to §6.2 codes: `missing` → `REQUIRED`, `string_too_short` → `TOO_SHORT`, `greater_than_equal` → `TOO_SMALL`, `string_pattern_mismatch` → `INVALID_FORMAT`, `enum`/`literal_error` → `INVALID_CHOICE`, `extra_forbidden` → `UNKNOWN_FIELD`.

---

## 7. Rate limits

Fixed-window counters in PostgreSQL `rate_limit_counters` [SAD §19.11, A-17, DB D-10]. One route can use several limiters; the request is refused if any is over its limit.

| Limiter | Key | Limits | Endpoints |
|---|---|---|---|
| `otp_request_phone` | phone hash | 3 / 15 min, 10 / day | `POST /auth/otp/request` |
| `otp_request_ip` | IP hash | 20 / hour | `POST /auth/otp/request` |
| `otp_resend` **[NEW name for an SAD rule]** | phone hash | 1 / 30 s | `POST /auth/otp/request` (SAD §19.10 resend cooldown) |
| `otp_verify` | challenge | 5 attempts per challenge (stored on `otp_challenges.attempts`) | `POST /auth/otp/verify` |
| `otp_verify_ip` **[NEW]** | IP hash | 60 / hour | `POST /auth/otp/verify` (stops cycling challenges from one IP) |
| `refresh` | session | 120 / hour | `POST /auth/refresh` |
| `search` | user | 60 / min | `GET /workers/search`, `GET /workers/{id}`, `GET /jobs` (feed), `POST /matching/preview` |
| `job_create` | user | 10 / hour, 30 / day | `POST /jobs`, `POST /jobs/{id}/publish`, `POST /jobs/{id}/repost` |
| `application_create` | user | 30 / hour | `POST /positions/{id}/applications` |
| `offer_create` | user | 30 / hour | `POST /positions/{id}/offers` |
| `contact_reveal` | user | 20 / hour | `GET /assignments/{id}/contact` |
| `voice_extraction` | user | 5 / hour | `POST /worker/voice-extractions` |
| `upload` | user | 30 / hour | `POST /media/uploads` |
| `report_create` | user | 10 / day | `POST /reports` |
| `export` | user | 2 / day | `POST /privacy/requests` (`ACCESS_EXPORT`), `GET /admin/metrics/export.csv` |
| `review_submit` **[NEW]** | user | 30 / hour | `PUT /assignments/{id}/review`, `POST /reviews/{id}/response` |
| `beacon` **[NEW]** | user or IP hash | 120 / min | `POST /analytics/events` |
| `admin_phone_lookup` **[NEW]** | admin user | 30 / hour | `GET /admin/users?phone=` |

**Responses.** Every limited endpoint returns `RateLimit-Remaining` (the smallest remaining count across its limiters). A refused request returns:

```http
429 Too Many Requests
Retry-After: 540
RateLimit-Remaining: 0
{ "error": { "code": "RATE_LIMITED", "message": "Too many requests.",
             "fields": { "limiter": "otp_request_phone" }, "correlation_id": "…" } }
```

**Anti-enumeration.** `POST /auth/otp/request` returns the same `202` body for registered and unregistered numbers. When `otp_request_phone` is exceeded it still returns `429`, because a number nobody owns hits the same limit.

**Client IP.** Taken from `X-Forwarded-For` only when the immediate peer is Caddy (SAD §19.11).

**Failure mode.** If PostgreSQL is unavailable the whole API is unavailable anyway; rate limiting never "fails open".

---

## 8. Shared schemas

Pydantic v2 models reused across endpoints. All request models use `model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)`; all response models use `ConfigDict(from_attributes=True)`.

### 8.1 Money

```python
class PayUnit(StrEnum):
    HOUR = "HOUR"    # Instant only (DB O-4)
    DAY = "DAY"
    MONTH = "MONTH"  # Employment
    JOB = "JOB"      # Fixed price for the whole job

class Money(BaseModel):
    """Integer paise; never floats (A-11). Display formatting is a client concern."""
    amount_paise: int = Field(gt=0, le=100_000_000)     # up to Rs 10 lakh
    currency: Literal["INR"] = "INR"
    unit: PayUnit
```

```json
{ "amount_paise": 80000, "currency": "INR", "unit": "DAY" }
```

### 8.2 Location references

```python
class LocalityRef(BaseModel):
    """Public, approximate place. Never contains exact coordinates."""
    id: UUID
    name_en: str
    name_hi: str
    city: str

class DisplayPoint(BaseModel):
    """~500 m grid point (SAD §20.11). Only this is ever returned for maps."""
    lat: float
    lng: float

class Distance(BaseModel):
    km: float            # rounded: <1 -> 0.5 shown as "Under 1 km"; 1–10 -> nearest 0.5; >10 -> nearest 1
    label: str           # "Under 1 km", "2.5 km", "14 km" (English; client may rebuild from km)

class LocationInput(BaseModel):
    """What clients send. Either a locality alone, or a locality plus a device point.

    The device point is used once to set the protected location and is never echoed back.
    Requires LOCATION_MATCHING consent when `point` is given (SAD §20.9)."""
    locality_id: UUID
    point: GeoPointIn | None = None

class GeoPointIn(BaseModel):
    lat: float = Field(ge=6.0, le=37.5)     # India bounding box
    lng: float = Field(ge=68.0, le=97.5)
    accuracy_m: int | None = Field(default=None, ge=0, le=5000)
```

If `point` is omitted, the locality centroid becomes the protected location and `location_precision = LOCALITY`.

### 8.3 Trust badges

```python
class BadgeKind(StrEnum):
    PHONE = "PHONE"; IDENTITY = "IDENTITY"; ADDRESS = "ADDRESS"
    SKILL = "SKILL"; WORK_HISTORY = "WORK_HISTORY"; BACKGROUND = "BACKGROUND"

class BadgeStatus(StrEnum):
    NOT_STARTED = "NOT_STARTED"; PENDING = "PENDING"; VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"; EXPIRED = "EXPIRED"; REVOKED = "REVOKED"

class TrustBadge(BaseModel):
    """One of the six separate badges (Report §4.4). `is_mock` must be shown in the UI (TRUST-003)."""
    kind: BadgeKind
    status: BadgeStatus
    is_mock: bool
    evidence_type: str | None       # 'OTP', 'MOCK_AADHAAR', 'SELF_DECLARED', ...
    decided_at: datetime | None
    expires_at: datetime | None
```

Public projections show only `VERIFIED`, `PENDING` and `NOT_STARTED` (the Report's three states); `REJECTED`, `EXPIRED` and `REVOKED` are shown to the subject and admins, and appear as `NOT_STARTED` to everyone else [API-A02].

### 8.4 Rating summary

```python
class RatingSummary(BaseModel):
    """Always show the count with the average (SAD §15.7, REV-011)."""
    average: float | None        # display average of published reviews, 1 decimal; null when count = 0
    count: int
    dimension_averages: dict[str, float]   # e.g. {"quality": 4.7, "punctuality": 4.5}
    completed_assignments: int
    repeat_hire_count: int
```

`smoothed_score` is used for ranking only and is not returned outside the explanation endpoint (REV-012).

### 8.5 Match result

```python
class MatchComponents(BaseModel):
    """Weighted contributions on the 0–100 scale (SAD §15.8). Sum ≈ score (±0.1 rounding)."""
    S: float; D: float; A: float; E: float; R: float; W: float

class MatchReason(BaseModel):
    code: str                     # SKILL_PRIMARY_FULL, DISTANCE, AVAILABLE_NOW, ... (SAD §15.11)
    params: dict[str, str | int | float] = {}   # {"k": 1, "n": 2} / {"years": 8, "trade": "plumber"}

class MatchInfo(BaseModel):
    score: float                  # one decimal
    components: MatchComponents
    reasons: list[MatchReason]    # up to 4, ordered by weighted contribution
    match_event_id: UUID | None   # null if telemetry write failed (loss-tolerant, DB §6.4)
    config_version: str           # 'mc-2026-12-v1'
```

### 8.6 People summaries

```python
class PublicDemandSummary(BaseModel):
    """What a worker sees about a hirer (TRUST-008, two-sided trust)."""
    user_id: UUID
    display_name: str              # "Neha S." style: first name + initial
    account_kind: Literal["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"]
    business_name: str | None
    phone_verified: bool
    rating: RatingSummary          # as_role = DEMAND
    member_since: date

class WorkerCard(BaseModel):
    """Compact worker used in lists (search, applicants, dispatch)."""
    user_id: UUID
    display_name: str
    photo_url: str | None          # presigned, 15 min
    primary_trade: str
    experience_years: int
    locality: LocalityRef
    distance: Distance | None
    availability: Literal["NOW", "SOON", "SCHEDULED", "BUSY"]
    expected_wage: Money | None    # in the unit relevant to the request
    rating: RatingSummary
    badges: list[TrustBadge]
```

**Display names.** Public projections show the first name plus last initial ("Ramesh K.") **[API-A03]**. The full display name is shown to the owner and, after confirmation, to the assignment counterparty.

### 8.7 Page

```python
T = TypeVar("T")

class Page(BaseModel, Generic[T]):
    items: list[T]
    next_cursor: str | None
```

### 8.8 Common enums

| Enum | Values | Source |
|---|---|---|
| `DemandType` | `INSTANT`, `PROJECT`, `EMPLOYMENT` | DB §5.7 |
| `JobStatus` | `DRAFT`, `OPEN`, `PARTIALLY_FILLED`, `FILLED`, `IN_PROGRESS`, `COMPLETED`, `CLOSED`, `CANCELLED`, `EXPIRED`, `SUSPENDED` | SAD §13.9 |
| `PositionStatus` | `OPEN`, `PARTIALLY_FILLED`, `FILLED`, `CLOSED` | |
| `ApplicationStatus` | `SUBMITTED`, `SHORTLISTED`, `SELECTED`, `REJECTED`, `WITHDRAWN`, `EXPIRED` | |
| `OfferStatus` | `SENT`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED` | |
| `AssignmentStatus` | `PENDING_CONFIRMATION`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETION_PENDING`, `COMPLETED`, `CANCELLED`, `DISPUTED`, `NO_SHOW_REVIEW` | |
| `ReviewStatus` | `SUBMITTED`, `PUBLISHED`, `HIDDEN`, `REMOVED` | |
| `ReportStatus` | `OPEN`, `ASSIGNED`, `AWAITING_INFO`, `RESOLVED`, `DISMISSED` | |
| `ReportCategory` | `FRAUD`, `HARASSMENT`, `UNSAFE_CONDITIONS`, `FAKE_JOB`, `NON_PAYMENT`, `MISCONDUCT`, `NO_SHOW`, `COMPLETION_DISPUTE`, `DISCRIMINATION`, `INAPPROPRIATE_CONTENT`, `PRIVACY`, `OTHER` | DB §5.10 |
| `CancelReason` (client-sendable) | `SCHEDULE_CONFLICT`, `FOUND_OTHER_WORK`, `FOUND_OTHER_WORKER`, `JOB_NO_LONGER_NEEDED`, `TERMS_CHANGED`, `SAFETY_CONCERN`, `OTHER` | SAD §13.11 (`CONFIRMATION_TIMEOUT`, `JOB_CANCELLED`, `ADMIN_RESOLUTION` are system-only) |
| `ConsentPurpose` | `TERMS_PRIVACY`, `PROFILE_PUBLICATION`, `LOCATION_MATCHING`, `CONTACT_REVEAL`, `VOICE_PROCESSING`, `OPTIONAL_NOTIFICATIONS`, `MOCK_VERIFICATION_DEMO` | SAD §20.9 |
| `BenefitLevel` | `REQUIRED`, `PREFERRED`, `NOT_NEEDED` (worker side); jobs use `PROVIDED`, `NOT_PROVIDED` **[API-A04]** | DB §5.5.1 |

---
## 9. Endpoint catalogue (summary table)

Base path `/api/v1`. This table replaces SAD Appendix C (it keeps every SAD row and adds the ones marked **[NEW]**). Columns: **Auth** (P, U, W, D, A(`perm`)), **I** idempotency key required, **RL** rate limiter (§7), **RA** recent auth required, **§** section with the full definition.

| # | Method | Path | Auth | I | RL | RA | § |
|---:|---|---|---|:-:|---|:-:|---|
| 1 | POST | `/auth/otp/request` | P (U for `REAUTH`) | | `otp_request_phone`, `otp_request_ip`, `otp_resend` | | 10.1 |
| 2 | POST | `/auth/otp/verify` | P (U for `REAUTH`) | | `otp_verify`, `otp_verify_ip` | | 10.2 |
| 3 | POST | `/auth/refresh` | cookie + CSRF | | `refresh` | | 10.3 |
| 4 | POST | `/auth/sign-out` | cookie + CSRF | | | | 10.4 |
| 5 | GET | `/me` | U | | | | 10.5 |
| 6 | PATCH | `/me` | U | | | | 10.6 |
| 7 | POST | `/me/capabilities/{capability}` | U | ✓ | | | 10.7 |
| 8 | GET | `/me/sessions` | U | | | | 10.8 |
| 9 | DELETE | `/me/sessions/{session_id}` | U | | | | 10.9 |
| 10 | POST | `/me/sessions/revoke-all` **[NEW]** | U | ✓ | | ✓ | 10.10 |
| 11 | POST | `/me/deactivation` **[NEW]** | U | ✓ | | | 10.11 |
| 12 | DELETE | `/me/deactivation` **[NEW]** | U | ✓ | | | 10.11 |
| 13 | POST | `/me/deletion-requests` | U | ✓ | | ✓ | 10.12 |
| 14 | POST | `/me/deletion-requests/{request_id}/cancel` **[NEW]** | U | ✓ | | | 10.13 |
| 15 | GET | `/me/notification-preferences` | U | | | | 22.5 |
| 16 | PUT | `/me/notification-preferences` | U | | | | 22.6 |
| 17 | GET | `/me/verifications` **[NEW]** | U | | | | 20.1 |
| 18 | GET | `/catalog/trades` | P | | | | 11.1 |
| 19 | GET | `/catalog/skills` | P | | | | 11.2 |
| 20 | GET | `/catalog/localities` | P | | | | 11.3 |
| 21 | POST | `/media/uploads` | U | ✓ | `upload` | | 12.1 |
| 22 | POST | `/media/{media_id}/finalize` | U (owner) | ✓ | | | 12.2 |
| 23 | GET | `/media/{media_id}` **[NEW]** | U (owner) | | | | 12.3 |
| 24 | GET | `/worker/profile` | W | | | | 13.1 |
| 25 | PUT | `/worker/profile` | W | | | | 13.2 |
| 26 | PATCH | `/worker/profile` | W | | | | 13.3 |
| 27 | POST | `/worker/profile/publish` | W | ✓ | | | 13.4 |
| 28 | POST | `/worker/profile/pause` | W | ✓ | | | 13.5 |
| 29 | POST | `/worker/profile/resume` | W | ✓ | | | 13.5 |
| 30 | GET | `/worker/profile/preview` | W | | | | 13.6 |
| 31 | GET | `/worker/availability` **[NEW]** | W | | | | 13.7 |
| 32 | PUT | `/worker/availability` | W | | | | 13.8 |
| 33 | GET | `/worker/unavailable-ranges` **[NEW]** | W | | | | 13.9 |
| 34 | PUT | `/worker/unavailable-ranges` | W | | | | 13.10 |
| 35 | GET | `/worker/portfolio` | W | | | | 13.11 |
| 36 | POST | `/worker/portfolio` | W | ✓ | `upload` | | 13.12 |
| 37 | PATCH | `/worker/portfolio/{item_id}` **[NEW]** | W | | | | 13.13 |
| 38 | DELETE | `/worker/portfolio/{item_id}` | W | | | | 13.14 |
| 39 | GET | `/worker/work-history` **[NEW]** | W | | | | 13.15 |
| 40 | POST | `/worker/work-history` **[NEW]** | W | ✓ | | | 13.16 |
| 41 | PATCH | `/worker/work-history/{entry_id}` **[NEW]** | W | | | | 13.17 |
| 42 | DELETE | `/worker/work-history/{entry_id}` **[NEW]** | W | | | | 13.17 |
| 43 | POST | `/worker/voice-extractions` | W | ✓ | `voice_extraction` | | 14.1 |
| 44 | GET | `/worker/voice-extractions/{extraction_id}` | W (owner) | | | | 14.2 |
| 45 | POST | `/worker/voice-extractions/{extraction_id}/confirm` **[DB §6.3]** | W (owner) | ✓ | | | 14.3 |
| 46 | POST | `/worker/voice-extractions/{extraction_id}/abandon` | W (owner) | ✓ | | | 14.4 |
| 47 | GET | `/demand/profile` **[NEW]** | D | | | | 15.1 |
| 48 | PUT | `/demand/profile` **[NEW]** | D | | | | 15.2 |
| 49 | GET | `/jobs` | W (feed) / D (`owner=me`) | | `search` (feed) | | 16.1 |
| 50 | POST | `/jobs` | D | ✓ | `job_create` | | 16.2 |
| 51 | GET | `/jobs/{job_id}` | U | | | | 16.3 |
| 52 | PATCH | `/jobs/{job_id}` | D (owner) | | | | 16.4 |
| 53 | POST | `/jobs/{job_id}/publish` | D (owner) | ✓ | `job_create` | | 16.5 |
| 54 | POST | `/jobs/{job_id}/close` | D (owner) | ✓ | | | 16.6 |
| 55 | POST | `/jobs/{job_id}/cancel` | D (owner) | ✓ | | | 16.7 |
| 56 | POST | `/jobs/{job_id}/repost` | D (owner) | ✓ | `job_create` | | 16.8 |
| 57 | GET | `/jobs/{job_id}/dispatch` | D (owner) | | | | 16.9 |
| 58 | GET | `/jobs/{job_id}/applications` | D (owner) | | | | 16.10 |
| 59 | GET | `/workers/search` | D | | `search` | | 17.1 |
| 60 | GET | `/workers/{user_id}` | U | | `search` | | 17.2 |
| 61 | POST | `/matching/preview` | D | | `search` | | 17.3 |
| 62 | GET | `/matching/explanations/{match_event_id}/{user_id}` | D (requester) | | | | 17.4 |
| 63 | POST | `/positions/{position_id}/applications` | W | ✓ | `application_create` | | 18.1 |
| 64 | GET | `/applications` | W | | | | 18.2 |
| 65 | GET | `/applications/{application_id}` **[NEW]** | W (applicant) / D (owner) | | | | 18.3 |
| 66 | POST | `/applications/{application_id}/withdraw` | W (applicant) | ✓ | | | 18.4 |
| 67 | POST | `/applications/{application_id}/shortlist` | D (owner) | ✓ | | | 18.5 |
| 68 | POST | `/applications/{application_id}/reject` | D (owner) | ✓ | | | 18.5 |
| 69 | POST | `/applications/{application_id}/select` | D (owner) | ✓ | | | 18.6 |
| 70 | POST | `/positions/{position_id}/offers` | D (owner) | ✓ | `offer_create` | | 18.7 |
| 71 | GET | `/offers` | W / D (`sent=true`) | | | | 18.8 |
| 72 | GET | `/offers/{offer_id}` **[NEW]** | W (invitee) / D (owner) | | | | 18.9 |
| 73 | POST | `/offers/{offer_id}/accept` | W (invitee) | ✓ | | | 18.10 |
| 74 | POST | `/offers/{offer_id}/decline` | W (invitee) | ✓ | | | 18.11 |
| 75 | POST | `/offers/{offer_id}/cancel` | D (sender) | ✓ | | | 18.11 |
| 76 | GET | `/assignments` | U (participant) | | | | 18.12 |
| 77 | GET | `/assignments/{assignment_id}` | U (participant) | | | | 18.13 |
| 78 | POST | `/assignments/{assignment_id}/confirm` | W (participant) | ✓ | | | 18.14 |
| 79 | POST | `/assignments/{assignment_id}/start` | U (participant) | ✓ | | | 18.15 |
| 80 | POST | `/assignments/{assignment_id}/completion` | U (participant) | ✓ | | | 18.16 |
| 81 | POST | `/assignments/{assignment_id}/completion/confirm` **[NEW]** | U (participant) | ✓ | | | 18.16 |
| 82 | POST | `/assignments/{assignment_id}/completion/dispute` | U (participant) | ✓ | | | 18.17 |
| 83 | POST | `/assignments/{assignment_id}/cancel` | U (participant) | ✓ | | | 18.18 |
| 84 | POST | `/assignments/{assignment_id}/no-show` | U (participant) | ✓ | | | 18.19 |
| 85 | GET | `/assignments/{assignment_id}/contact` | U (participant) | | `contact_reveal` | | 18.20 |
| 86 | GET | `/assignments/{assignment_id}/review` | U (participant) | | | | 19.1 |
| 87 | PUT | `/assignments/{assignment_id}/review` | U (participant) | ✓ | `review_submit` | | 19.2 |
| 88 | POST | `/reviews/{review_id}/response` | U (subject) | ✓ | `review_submit` | | 19.3 |
| 89 | GET | `/users/{user_id}/reviews` | U | | | | 19.4 |
| 90 | POST | `/verification/{kind}/start` | U | ✓ | | | 20.2 |
| 91 | GET | `/blocks` **[NEW]** | U | | | | 21.1 |
| 92 | POST | `/blocks/{user_id}` | U | | | | 21.2 |
| 93 | DELETE | `/blocks/{user_id}` | U | | | | 21.2 |
| 94 | POST | `/reports` | U | ✓ | `report_create` | | 21.3 |
| 95 | GET | `/reports` | U | | | | 21.4 |
| 96 | GET | `/reports/{report_id}` **[NEW]** | U (reporter or subject) | | | | 21.5 |
| 97 | POST | `/reports/{report_id}/statement` **[NEW]** | U (subject) | ✓ | | | 21.6 |
| 98 | GET | `/notifications` | U | | | | 22.1 |
| 99 | GET | `/notifications/unread-count` **[DB §6.1]** | U | | | | 22.2 |
| 100 | POST | `/notifications/{notification_id}/read` | U | | | | 22.3 |
| 101 | POST | `/notifications/read-all` | U | | | | 22.4 |
| 102 | GET | `/privacy/consents` | U | | | | 23.1 |
| 103 | POST | `/privacy/consents` | U | | | | 23.2 |
| 104 | POST | `/privacy/requests` | U | ✓ | `export` (export only) | ✓ | 23.3 |
| 105 | GET | `/privacy/requests` | U | | | | 23.4 |
| 106 | GET | `/privacy/requests/{request_id}` **[NEW]** | U (owner) | | | | 23.5 |
| 107 | POST | `/analytics/events` **[NEW]** | U | | `beacon` | | 24.1 |
| 108 | GET | `/admin/me` **[NEW]** | any admin | | | | 25.1 |
| 109 | GET | `/admin/users` | A(`users.read`); `phone=` needs A(`users.phone_lookup`) | | `admin_phone_lookup` (phone) | | 25.2 |
| 110 | GET | `/admin/users/{user_id}` **[NEW]** | A(`users.read`) | | | | 25.2 |
| 111 | POST | `/admin/users/{user_id}/suspension` | A(`users.suspend`) | ✓ | | | 25.3 |
| 112 | DELETE | `/admin/users/{user_id}/suspension` | A(`users.suspend`) | ✓ | | | 25.3 |
| 113 | POST | `/admin/users/{user_id}/sessions/revoke` | A(`users.revoke_sessions`) | ✓ | | | 25.3 |
| 114 | GET | `/admin/assignments/{assignment_id}` **[NEW]** | A(`reports.read`) | | | | 25.4 |
| 115 | POST | `/admin/assignments/{assignment_id}/contact-reveal` **[NEW]** | A(`contact.support_reveal`) | ✓ | `contact_reveal` | | 25.4 |
| 116 | GET | `/admin/jobs` | A(`jobs.moderate`) | | | | 25.5 |
| 117 | GET | `/admin/jobs/{job_id}` **[NEW]** | A(`jobs.moderate`) | | | | 25.5 |
| 118 | POST | `/admin/jobs/{job_id}/suspension` | A(`jobs.moderate`) | ✓ | | | 25.5 |
| 119 | DELETE | `/admin/jobs/{job_id}/suspension` | A(`jobs.moderate`) | ✓ | | | 25.5 |
| 120 | POST | `/admin/job-media/{media_id}/moderation` **[NEW]** | A(`jobs.moderate`) | ✓ | | | 25.5 |
| 121 | GET | `/admin/verification-records` | A(`verification.review`) | | | | 25.6 |
| 122 | POST | `/admin/verification-records/{record_id}/decision` | A(`verification.review`) | ✓ | | | 25.6 |
| 123 | GET | `/admin/reports` | A(`reports.read`) | | | | 25.7 |
| 124 | GET | `/admin/reports/{report_id}` | A(`reports.read`) | | | | 25.7 |
| 125 | POST | `/admin/reports/{report_id}/assignment` | A(`reports.resolve`) | ✓ | | | 25.7 |
| 126 | POST | `/admin/reports/{report_id}/notes` | A(`reports.resolve`) | ✓ | | | 25.7 |
| 127 | POST | `/admin/reports/{report_id}/awaiting-info` **[NEW]** | A(`reports.resolve`) | ✓ | | | 25.7 |
| 128 | POST | `/admin/reports/{report_id}/resolution` | A(`reports.resolve`) | ✓ | | | 25.7 |
| 129 | GET | `/admin/reviews` | A(`reviews.moderate`) | | | | 25.8 |
| 130 | POST | `/admin/reviews/{review_id}/moderation` | A(`reviews.moderate`) | ✓ | | | 25.8 |
| 131 | POST | `/admin/review-responses/{review_id}/moderation` **[NEW]** | A(`reviews.moderate`) | ✓ | | | 25.8 |
| 132 | POST | `/admin/portfolio/{item_id}/moderation` | A(`portfolio.moderate`) | ✓ | | | 25.8 |
| 133 | POST | `/admin/work-history/{entry_id}/moderation` **[NEW]** | A(`portfolio.moderate`) | ✓ | | | 25.8 |
| 134 | GET | `/admin/metrics/overview` | A(`analytics.read`) | | | | 25.9 |
| 135 | GET | `/admin/metrics/funnel` | A(`analytics.read`) | | | | 25.9 |
| 136 | GET | `/admin/metrics/export.csv` | A(`analytics.export`) | | `export` | | 25.9 |
| 137 | GET | `/admin/audit-logs` | A(`audit.read`) | | | | 25.10 |
| 138 | GET | `/admin/system/overview` | A(`system.read`) | | | | 25.11 |
| 139 | GET | `/admin/system/jobs` | A(`system.read`) | | | | 25.11 |
| 140 | POST | `/admin/system/jobs/{job_id}/replay` | A(`system.replay_jobs`) | ✓ | | | 25.11 |
| 141 | GET | `/admin/match-configs` | A(`match_config.manage`) | | | | 25.12 |
| 142 | POST | `/admin/match-configs` | A(`match_config.manage`) | ✓ | | | 25.12 |
| 143 | POST | `/admin/match-configs/{version}/activate` | A(`match_config.manage`) | ✓ | | | 25.12 |
| 144 | GET | `/admin/roles` | A(`roles.manage`) | | | | 25.13 |
| 145 | POST | `/admin/roles` | A(`roles.manage`) | ✓ | | ✓ | 25.13 |
| 146 | DELETE | `/admin/roles/{grant_id}` | A(`roles.manage`) | ✓ | | ✓ | 25.13 |
| 147 | POST | `/admin/demo/reset` | A(`demo.reset`), non-production only | ✓ | | | 25.14 |
| 148 | GET | `/health/live` | P | | | | 26.1 |
| 149 | GET | `/health/ready` | P | | | | 26.1 |
| 150 | GET | `/health/dependencies` | A(`system.read`) | | | | 26.2 |

**Count:** 150 operations: 116 from SAD Appendix C (the SAD wrote several as one row, e.g. `GET/POST` or `/close`, `/cancel`, `/repost`; they are split here), 2 named in DB §6.1/§6.3, 32 new. Nothing from SAD Appendix C was dropped; `GET/PATCH /notification-preferences` moved to `/me/notification-preferences` [API-D05].

---

## 10. Identity and account endpoints

Module `identity` (plus `privacy` for deletion). Tables: `users`, `user_capabilities`, `otp_challenges`, `auth_sessions`, `demand_profiles` (created on capability grant [API-D06]), `privacy_requests`, `audit_logs`.

### 10.1 POST /auth/otp/request

Start sign-in (or step-up) by sending a one-time code.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| P (`SIGN_IN`); U (`REAUTH`) | – | `otp_request_phone`, `otp_request_ip`, `otp_resend` | – | AUTH-001, AUTH-002, AUTH-009 | `otp_challenges` (insert), `rate_limit_counters`, `users` (REAUTH read) |

**Request**

```python
class OtpRequestIn(BaseModel):
    """Phone in any common Indian format; normalised server-side to E.164 (+91XXXXXXXXXX)."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    phone: str | None = Field(default=None, min_length=10, max_length=16,
                              examples=["+919999900001", "9999900001"])
    purpose: Literal["SIGN_IN", "REAUTH"] = "SIGN_IN"
```

```json
{ "phone": "+919999900001", "purpose": "SIGN_IN" }
```

**Response `202 Accepted`**

```python
class OtpChallengeOut(BaseModel):
    challenge_id: UUID
    expires_in_seconds: int          # 300
    resend_after_seconds: int        # 30
    dev_code: str | None = None      # only when OTP_MOCK_ECHO=true (local/demo), SAD §18.11
```

```json
{ "challenge_id": "0193a8f2-1c2d-7e00-9a10-55aa66bb77cc", "expires_in_seconds": 300,
  "resend_after_seconds": 30, "dev_code": "482913" }
```

**Rules**

1. `SIGN_IN`: `phone` required, must normalise to a valid Indian mobile (`+91` followed by 10 digits starting 6–9) → otherwise `422 VALIDATION_FAILED {"phone": "INVALID_FORMAT"}`. `REAUTH`: bearer required, `phone` must be absent (`400 MALFORMED_REQUEST {"phone": "UNKNOWN_FIELD"}`); the account's own phone is used.
2. Rate limits by phone hash and IP hash (§7), plus the 30-second resend cooldown.
3. In production with demo users (AUTH-009): numbers in the reserved demo range are refused unless `ENV` is not production.
4. Insert `otp_challenges` with `code_hash = HMAC-SHA256(OTP_PEPPER, challenge_id ‖ code)`, `expires_at = now + 5 min`.
5. Call `OtpSender.send` **after** the insert commits (no external call inside a transaction).
6. The response is identical whether or not the number has an account (anti-enumeration, SAD §19.6).
7. A suspended user still gets `202`; suspension is reported at verify time so the code path is the same.

**Errors:** `422 VALIDATION_FAILED`, `429 RATE_LIMITED`, `503 DEPENDENCY_UNAVAILABLE {"dependency": "otp"}` (real provider down; the challenge row is kept so a retry with a new request works).

### 10.2 POST /auth/otp/verify

Exchange the code for a session (SIGN_IN) or refresh `recent_auth_at` (REAUTH).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| P; U for `REAUTH` challenges | – | `otp_verify`, `otp_verify_ip` | – | AUTH-001, AUTH-002, AUTH-003 | `otp_challenges`, `users`, `verification_records` (PHONE), `auth_sessions`, `audit_logs` (admins), *(Mongo)* `notification_preferences` (none) |

**Request**

```python
class OtpVerifyIn(BaseModel):
    challenge_id: UUID
    code: str = Field(pattern=r"^[0-9]{6}$")
    device_label: str | None = Field(default=None, max_length=60)   # "Chrome on Android", shown in /me/sessions
```

**Response `200 OK` (SIGN_IN)**

```http
Set-Cookie: workly_rt=<sid>.<secret>; HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth; Max-Age=2592000
Set-Cookie: workly_csrf=<random>; Secure; SameSite=Lax; Path=/; Max-Age=2592000
```

```python
class SessionUser(BaseModel):
    id: UUID
    display_name: str | None
    locale: Literal["en", "hi"]
    status: Literal["ACTIVE", "DEACTIVATED", "PENDING_DELETION"]
    capabilities: list[Literal["WORKER", "DEMAND"]]
    is_admin: bool
    is_new: bool                       # true when the users row was created by this verify
    pending_consents: list[ConsentPurpose]   # e.g. ["TERMS_PRIVACY"] until accepted

class SignInOut(BaseModel):
    access_token: str
    token_type: Literal["Bearer"] = "Bearer"
    expires_in: int                    # 900
    user: SessionUser
```

```json
{ "access_token": "eyJhbGciOiJIUzI1NiIsImtpZCI6ImsxIn0…", "token_type": "Bearer", "expires_in": 900,
  "user": { "id": "0193a4b2-11aa-7c00-8e1f-5d2c9b7a6e01", "display_name": null, "locale": "hi",
            "status": "ACTIVE", "capabilities": [], "is_admin": false, "is_new": true,
            "pending_consents": ["TERMS_PRIVACY"] } }
```

**Response `200 OK` (REAUTH)**: `{ "recent_auth_until": "2026-12-02T15:40:00Z" }`, no cookies changed.

**Rules**

1. `SELECT … FOR UPDATE` the challenge. Not found, consumed, expired, or `attempts >= 5` → `401 OTP_INVALID`.
2. Increment `attempts` first (committed even when the code is wrong).
3. Constant-time compare of the HMAC. Wrong → `401 OTP_INVALID`.
4. Mark `consumed_at`. For `SIGN_IN`: find the user by `phone_hash`, or create one (`status ACTIVE`, `locale` from `Accept-Language`, `phone_verified_at = now`) and a `verification_records` row (`PHONE`, `VERIFIED`, `is_mock = false`, `evidence_type = 'OTP'`).
5. `users.status = SUSPENDED` → `403 ACCOUNT_SUSPENDED` (no session created). `DELETED` cannot happen (phone cleared). `PENDING_DELETION` → session is created and `user.status` tells the client to offer "Cancel deletion" (SAD §13.12).
6. Create `auth_sessions` (`absolute_expiry = now + 30 d`, `recent_auth_at = now`, `user_agent` truncated to 200).
7. Admin users: audit `admin.sign_in` (SAD §19.9).
8. `REAUTH` challenge: must belong to the bearer's user; sets `auth_sessions.recent_auth_at = now` on the bearer's `sid`.

**Errors:** `401 OTP_INVALID`, `403 ACCOUNT_SUSPENDED`, `429 RATE_LIMITED`.

### 10.3 POST /auth/refresh

Rotate the refresh token and get a new access token. Behaviour table in §4.4.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| `workly_rt` cookie + `X-CSRF-Token` | – | `refresh` | – | AUTH-003 | `auth_sessions`, `users`, `audit_logs` (reuse) |

**Request:** no body.
**Response `200`:** `SignInOut` (same as verify, `is_new = false`) + rotated `workly_rt` cookie.
**Errors:** `401 SESSION_EXPIRED`, `401 SESSION_REVOKED`, `403 CSRF_FAILED`, `403 ACCOUNT_SUSPENDED`, `429 RATE_LIMITED`.

### 10.4 POST /auth/sign-out

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| cookie + CSRF | – | – | – | AUTH-004 | `auth_sessions` |

**Response `204`**, cookies cleared (`Max-Age=0`). Signing out an already-revoked session is still `204` (idempotent by nature). **Errors:** `403 CSRF_FAILED`.

### 10.5 GET /me

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – | – | – | AUTH-005, AUTH-006 | `users`, `user_capabilities`, `admin_role_grants`, `consent_records`, `privacy_requests` |

**Response `200`**

```python
class MeOut(BaseModel):
    id: UUID
    phone_e164: str                   # own phone: owner projection only (SAD §20.10)
    display_name: str | None
    locale: Literal["en", "hi"]
    status: Literal["ACTIVE", "DEACTIVATED", "PENDING_DELETION"]
    capabilities: list[Literal["WORKER", "DEMAND"]]
    is_admin: bool
    has_worker_profile: bool
    has_demand_profile: bool
    pending_consents: list[ConsentPurpose]
    deletion_scheduled_for: datetime | None
    version: int
    created_at: datetime
```

```json
{ "id": "0193a4b2-11aa-7c00-8e1f-5d2c9b7a6e01", "phone_e164": "+919999900001",
  "display_name": "Ramesh Kumar", "locale": "hi", "status": "ACTIVE",
  "capabilities": ["WORKER"], "is_admin": false, "has_worker_profile": true,
  "has_demand_profile": false, "pending_consents": [], "deletion_scheduled_for": null,
  "version": 3, "created_at": "2026-11-20T09:00:00Z" }
```

### 10.6 PATCH /me

Update name and language.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – (naturally idempotent) | – | – | AUTH-006 | `users` |

```python
class MePatchIn(BaseModel):
    expected_version: int = Field(ge=1)
    display_name: str | None = Field(default=None, min_length=2, max_length=60)
    locale: Literal["en", "hi"] | None = None
```

**Rules:** at least one of `display_name`, `locale` → otherwise `422 {"_": "REQUIRED"}`. `display_name` letters, spaces, `.`, `'`, `-` only (Devanagari allowed) → `INVALID_FORMAT`. Changing `display_name` here does not rename an existing worker or demand profile (they have their own names, edited on their own endpoints).
**Response `200`:** `MeOut`. **Errors:** `409 STALE_VERSION`, `422 VALIDATION_FAILED`.

### 10.7 POST /me/capabilities/{capability}

Add the worker or hirer capability (spec path `/me/roles/*`, renamed so it is not confused with admin roles).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | ✓ | – | – | AUTH-005 | `user_capabilities`, `demand_profiles` [API-D06], `audit_logs` (no) |

Path `capability`: `worker` or `demand` (lower case in the path, upper case in data).

```python
class CapabilityIn(BaseModel):
    """Only used for `demand`; ignored-but-forbidden for `worker` (send no body)."""
    demand_display_name: str | None = Field(default=None, min_length=2, max_length=60)
    account_kind: Literal["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"] = "HOUSEHOLD"
    business_name: str | None = Field(default=None, max_length=100)
```

**Rules**

1. `users.display_name` must be set (or `demand_display_name` given for `demand`) → `422 PROFILE_INCOMPLETE {"display_name": "REQUIRED"}`.
2. Already held → `200` with the current `MeOut` (no error; adding is idempotent by meaning).
3. `demand`: insert `demand_profiles` in the same transaction.
4. The current access token's `caps` claim is stale after this call; the response includes a fresh `access_token` so the client does not need to refresh.

**Response `201`** (`200` if already held): `{ "me": MeOut, "access_token": "…", "expires_in": 900 }`.
**Errors:** `422 PROFILE_INCOMPLETE`, `404 NOT_FOUND` (unknown capability in path).

Removing a capability is not offered in the MVP; users pause their worker profile or stop posting jobs instead **[API-A05]**.

### 10.8 GET /me/sessions

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – | – | – | AUTH-004 | `auth_sessions` |

**Response `200`** (not paginated; at most the active sessions, typically < 10):

```python
class SessionOut(BaseModel):
    id: UUID
    device_label: str | None       # from verify, or derived from User-Agent ("Chrome on Android")
    created_at: datetime
    last_used_at: datetime
    is_current: bool

class SessionsOut(BaseModel):
    items: list[SessionOut]
```

### 10.9 DELETE /me/sessions/{session_id}

Sign out one other device. **Response `204`.** Revoking the current session here is allowed and equals sign-out (cookies are not cleared by this route; the client should call `/auth/sign-out` instead). **Errors:** `404 SESSION_NOT_FOUND` (not yours, or already revoked). Writes `auth_sessions.revoked_reason = SIGN_OUT`. AUTH-004.

### 10.10 POST /me/sessions/revoke-all **[NEW]**

Sign out everywhere except, optionally, this device. Needed because SAD §19.10 lists "revoking all sessions" as a recent-auth action but Appendix C had no route.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U, sensitive | ✓ | – | ✓ | AUTH-004 | `auth_sessions`, `audit_logs` (`security.revoke_all`) |

```python
class RevokeAllIn(BaseModel):
    keep_current: bool = True
```

**Response `200`:** `{ "revoked_count": 3 }`. **Errors:** `403 RECENT_AUTH_REQUIRED`.

### 10.11 POST /me/deactivation and DELETE /me/deactivation **[NEW]**

Deactivate the account (AUTH-008): hide from discovery without deleting data; and reactivate.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | ✓ | – | – | AUTH-008 | `users.status`, `worker_profiles.publication_state`, `jobs`, `assignments` (read) |

**POST rules:** active assignments (`PENDING_CONFIRMATION` … `COMPLETION_PENDING`) → `409 ACTIVE_ASSIGNMENTS`. Otherwise `users.status = DEACTIVATED`, worker profile → `PAUSED`, open jobs → `CLOSED`, open applications → `WITHDRAWN`, open offers sent → `CANCELLED`. **Response `200`:** `MeOut`.

```python
class DeactivateIn(BaseModel):
    reason_code: Literal["TAKING_A_BREAK", "FOUND_WORK", "NOT_USEFUL", "PRIVACY", "OTHER"]
    note: str | None = Field(default=None, max_length=300)
```

**DELETE rules:** `DEACTIVATED` → `ACTIVE`. The worker profile stays `PAUSED` until the worker resumes it (they should check availability first). **Response `200`:** `MeOut`. **Errors:** `409 INVALID_STATE_TRANSITION`.

While `DEACTIVATED`, every write except `DELETE /me/deactivation`, `/privacy/*`, `/me/deletion-requests` and `/auth/*` returns `403 ACCOUNT_DEACTIVATED` **[API-A06]**.

### 10.12 POST /me/deletion-requests

Schedule account deletion after a 14-day grace period (SAD §13.12).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U, sensitive | ✓ | – | ✓ | AUTH-007 | `privacy_requests`, `users`, `worker_profiles`, `jobs`, `assignments` (read), `background_jobs` (`privacy.execute_deletion`), `audit_logs` |

```python
class DeletionRequestIn(BaseModel):
    reason_code: Literal["NO_LONGER_NEEDED", "PRIVACY", "DUPLICATE_ACCOUNT", "OTHER"] | None = None
    note: str | None = Field(default=None, max_length=300)
```

**Rules**

1. Active assignments → `409 ACTIVE_ASSIGNMENTS` with their IDs.
2. Open deletion request → `409 DELETION_ALREADY_SCHEDULED`.
3. In one transaction: `privacy_requests` (`DELETION`, `VERIFIED`, `scheduled_for = now + 14 d`), `users.status = PENDING_DELETION`, profile paused, jobs closed, enqueue `privacy.execute_deletion(run_at = scheduled_for)`.

**Response `202`**

```json
{ "request_id": "0193b000-…", "status": "VERIFIED", "scheduled_for": "2026-12-16T15:20:00Z",
  "can_cancel_until": "2026-12-16T15:20:00Z" }
```

**Errors:** `403 RECENT_AUTH_REQUIRED`, `409 ACTIVE_ASSIGNMENTS`, `409 DELETION_ALREADY_SCHEDULED`.

### 10.13 POST /me/deletion-requests/{request_id}/cancel **[NEW]**

Cancel during the grace period (SAD §13.12 "the user can cancel during the grace period by signing in"). Sets the request to `CANCELLED`, `users.status = ACTIVE`, removes the scheduled job (marks it `SUCCEEDED` with `last_error_code = CANCELLED`). The worker profile stays `PAUSED`. **Response `200`:** `MeOut`. **Errors:** `404 REQUEST_NOT_FOUND`, `409 INVALID_STATE_TRANSITION` (already `IN_PROGRESS`/`COMPLETED`). AUTH-007.

---

## 11. Catalogue endpoints

Module `catalog`. Public, cached 5 minutes (§3.11). Tables: `trades`, `skills`, `localities`.

### 11.1 GET /catalog/trades

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| P | – | – | – | PROF-001, JOB-006, SRCH-001 | `trades` |

Query: `include_inactive` (bool, default false; admin UI only).

```python
class TradeOut(BaseModel):
    code: str                 # 'plumber'
    label_en: str
    label_hi: str
    synonyms: list[str]       # 'mistri' etc.; used by client-side search box
    sort_order: int

class TradesOut(BaseModel):
    items: list[TradeOut]     # not paginated (six trades in the demo, < 100 ever)
```

### 11.2 GET /catalog/skills

Query: `trade` (code, optional; repeatable). Response `{ "items": [ { "code", "trade_code", "label_en", "label_hi" } ] }`. Unknown trade → `422 {"trade": "UNKNOWN_TRADE"}`.

### 11.3 GET /catalog/localities

Autocomplete and nearest-locality lookup (SRCH-006).

| Query | Type | Rule |
|---|---|---|
| `q` | string 1–60 | Trigram match on `name_en` and `name_hi` |
| `near_lat`, `near_lng` | float | Both or neither; returns localities nearest to the point (point is not stored) |
| `city` | string | Optional filter |
| `limit` | 1–20, default 10 | |

At least one of `q` or `near_*` is required → `422 {"q": "REQUIRED"}`.

```python
class LocalityOut(BaseModel):
    id: UUID
    name_en: str
    name_hi: str
    city: str
    state: str
    display_point: DisplayPoint     # centroid, already public
```

`{ "items": [LocalityOut, …] }`. `Cache-Control: public, max-age=300` only when `near_*` is absent.

---
## 12. Media endpoints

Module `media`. Bytes go from the browser straight to MinIO with a presigned PUT; the API only issues the URL, then processes the object (SAD §19.14, A-07). Table `media_objects`; job `media.process_image`.

### 12.1 POST /media/uploads

Reserve an upload and get a presigned PUT URL.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U (`VOICE_AUDIO` needs W) | ✓ | `upload` | – | PROF-008, PROF-009, JOB-012, VOICE-001 | `media_objects` (insert `PENDING_UPLOAD`), `consent_records` (voice) |

```python
class MediaKind(StrEnum):
    PROFILE_PHOTO = "PROFILE_PHOTO"
    PORTFOLIO = "PORTFOLIO"
    JOB_PHOTO = "JOB_PHOTO"
    VOICE_AUDIO = "VOICE_AUDIO"
    # PRIVACY_EXPORT is created only by the server

class UploadIn(BaseModel):
    kind: MediaKind
    content_type: str = Field(examples=["image/jpeg", "audio/webm"])
    size_bytes: int = Field(gt=0)
    duration_ms: int | None = Field(default=None, ge=1, le=90_000)   # required for VOICE_AUDIO
```

**Limits by kind** (SAD §19.14, DB §5.4):

| Kind | Allowed `content_type` | Max size | Other |
|---|---|---|---|
| `PROFILE_PHOTO` | `image/jpeg`, `image/png`, `image/webp` | 5 MB | Re-encoded to WebP 512 px |
| `PORTFOLIO` | same | 5 MB | Owner may hold at most 12 non-deleted portfolio items |
| `JOB_PHOTO` | same | 5 MB | Attached to a job via `media_ids` (max 4) |
| `VOICE_AUDIO` | `audio/webm`, `audio/ogg`, `audio/mp4` | 2 MB | `duration_ms` ≤ 90 000; needs `VOICE_PROCESSING` consent |

**Response `201`**

```python
class UploadOut(BaseModel):
    media_id: UUID
    upload_url: str                 # presigned PUT, expires in 5 minutes
    upload_method: Literal["PUT"] = "PUT"
    upload_headers: dict[str, str]  # must be sent exactly: Content-Type, Content-Length
    expires_at: datetime
```

```json
{ "media_id": "0193c100-…", "upload_url": "https://demo.example/storage/workly-private/PORTFOLIO/0193c100-…?X-Amz-…",
  "upload_method": "PUT", "upload_headers": { "Content-Type": "image/jpeg", "Content-Length": "834221" },
  "expires_at": "2026-12-02T15:30:00Z" }
```

**Errors:** `413 PAYLOAD_TOO_LARGE` (declared size over limit), `415 UNSUPPORTED_MEDIA_TYPE`, `422 VALIDATION_FAILED` (`duration_ms` missing/too long, `kind` count limit → `{"kind": "MAX_ITEMS"}`), `403 CONSENT_REQUIRED {"purpose": "VOICE_PROCESSING"}`, `403 FORBIDDEN` (voice without W), `503 DEPENDENCY_UNAVAILABLE {"dependency": "storage"}`.

**Client flow:** `POST /media/uploads` → `PUT upload_url` with the exact headers → `POST /media/{id}/finalize`. Abandoned `PENDING_UPLOAD` rows are purged after 24 h by `media.purge_expired`.

### 12.2 POST /media/{media_id}/finalize

Tell the server the upload finished; start processing.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U (owner) | ✓ | – | – | PROF-009 | `media_objects` (`PENDING_UPLOAD` → `PROCESSING`), `background_jobs` (`media.process_image`) |

**Rules:** server does a `HEAD` on the object: missing → `409 INVALID_STATE_TRANSITION {"current_status": "PENDING_UPLOAD"}` (client should retry the PUT); actual size over the kind limit → media `REJECTED` (`TOO_LARGE`) and `413`. Images: enqueue `media.process_image`. Voice: state goes straight to `READY` (it is never served back, only transcribed). Calling finalize again after success replays the stored response.

**Response `202`:** `MediaOut` (§12.3) with `state: "PROCESSING"` (images) or `"READY"` (voice).

### 12.3 GET /media/{media_id} **[NEW]**

Poll processing state and get a viewing URL for your own media.

```python
class MediaOut(BaseModel):
    id: UUID
    kind: MediaKind
    state: Literal["PENDING_UPLOAD", "PROCESSING", "READY", "REJECTED", "DELETED"]
    rejection_code: Literal["UNSUPPORTED_TYPE", "TOO_LARGE", "DECODE_FAILED"] | None
    url: str | None          # presigned GET (15 min) when READY and kind is an image; never for voice
    thumb_url: str | None    # portfolio only
    width_px: int | None
    height_px: int | None
    created_at: datetime
```

Only the owner can read this endpoint; other viewers receive media URLs embedded in the projections that show them [API-D12]. **Errors:** `404 MEDIA_NOT_FOUND`.

---

## 13. Worker profile, availability and portfolio endpoints

Module `workers`. Tables: `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `worker_unavailable_ranges`, `worker_work_history`, `portfolio_items`, plus `consent_records`, `verification_records`, `reputation_aggregates` (read). Every route requires the `WORKER` capability.

### 13.1 GET /worker/profile

The worker's own full profile (`OwnerWorkerProfile`, SAD §20.10).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | – | – | – | PROF-001…PROF-014 | all `workers` tables, `localities`, `verification_records`, `reputation_aggregates`, `media_objects` |

**Response `200`** (`404 WORKER_NOT_FOUND` until the first `PUT`):

```python
class WorkerTradeOut(BaseModel):
    trade_code: str
    is_primary: bool
    experience_years: int
    skill_level: Literal["HELPER", "SEMI_SKILLED", "SKILLED", "EXPERT"] | None
    expected_daily: Money | None
    expected_monthly: Money | None
    expected_hourly: Money | None
    wage_negotiable: bool

class WorkerPreferences(BaseModel):
    """DB §5.5.1; all optional."""
    model_config = ConfigDict(extra="forbid")
    food: Literal["REQUIRED", "PREFERRED", "NOT_NEEDED"] | None = None
    accommodation: Literal["REQUIRED", "PREFERRED", "NOT_NEEDED"] | None = None
    transport: Literal["REQUIRED", "PREFERRED", "NOT_NEEDED"] | None = None
    shift: list[Literal["DAY", "NIGHT"]] | None = None
    min_duration_days: int | None = Field(default=None, ge=1, le=365)
    max_duration_days: int | None = Field(default=None, ge=1, le=365)

class CompletenessOut(BaseModel):
    """PROF-003: computed, not stored."""
    percent: int                       # 0–100
    missing_required: list[str]        # field paths needed before publish
    missing_recommended: list[str]     # photo, bio, skills, portfolio, availability schedule

class OwnerWorkerProfile(BaseModel):
    user_id: UUID
    display_name: str
    bio: str | None
    photo: MediaOut | None
    locality: LocalityRef
    base_point: DisplayPoint | None     # own exact point, for editing only (SAD §20.10); null if precision LOCALITY
    location_precision: Literal["DEVICE", "LOCALITY"]
    service_radius_km: float
    trades: list[WorkerTradeOut]
    skills: list[str]
    preferences: WorkerPreferences
    publication_state: Literal["DRAFT", "PUBLISHED", "PAUSED", "SUSPENDED"]
    published_at: datetime | None
    source: Literal["MANUAL", "VOICE_ASSISTED"]
    availability: AvailabilityOut                 # §13.7
    badges: list[TrustBadge]
    rating: RatingSummary
    completeness: CompletenessOut
    allowed_actions: list[Literal["PUBLISH", "PAUSE", "RESUME"]]
    version: int
    updated_at: datetime
```

### 13.2 PUT /worker/profile

Create the profile (first save in onboarding) or replace the editable draft fields as a whole. Used by the onboarding wizard's final step and by voice confirmation (§14.3).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | – (create-or-replace by nature; the profile is unique per user) | – | – | PROF-001, PROF-002, PROF-011, PROF-013, PROF-014, VOICE-006 | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability` (create default row), `consent_records` (read) |

```python
class WorkerTradeIn(BaseModel):
    trade_code: str = Field(pattern=r"^[a-z_]{2,40}$")
    is_primary: bool
    experience_years: int = Field(ge=0, le=60)
    skill_level: Literal["HELPER", "SEMI_SKILLED", "SKILLED", "EXPERT"] | None = None
    expected_daily_paise: int | None = Field(default=None, ge=10_000, le=1_000_000)       # Rs 100–10,000
    expected_monthly_paise: int | None = Field(default=None, ge=100_000, le=30_000_000)  # Rs 1,000–3 lakh
    expected_hourly_paise: int | None = Field(default=None, ge=2_000, le=200_000)
    wage_negotiable: bool = True

class WorkerProfileIn(BaseModel):
    expected_version: int | None = Field(default=None, ge=1)   # None only when creating
    display_name: str = Field(min_length=2, max_length=60)
    bio: str | None = Field(default=None, max_length=500)
    photo_media_id: UUID | None = None
    location: LocationInput
    service_radius_km: float = Field(ge=1, le=50)
    trades: list[WorkerTradeIn] = Field(min_length=1, max_length=5)
    skills: list[str] = Field(default_factory=list, max_length=30)
    preferences: WorkerPreferences = WorkerPreferences()
    voice_extraction_id: UUID | None = None   # set by the client when the values came from voice review
```

**Rules (in order)**

1. Profile exists and `expected_version` missing → `409 STALE_VERSION`; profile does not exist and `expected_version` given → `404 WORKER_NOT_FOUND`.
2. Exactly one trade with `is_primary = true` → `422 {"trades": "ONE_PRIMARY_REQUIRED"}`; no duplicate `trade_code` → `DUPLICATE`; each trade exists and is active → `UNKNOWN_TRADE`.
3. Each skill exists, is active and belongs to one of the listed trades → `UNKNOWN_SKILL` / `SKILL_NOT_IN_TRADE`.
4. `location.locality_id` exists → `UNKNOWN_LOCALITY`. If `location.point` is given, `LOCATION_MATCHING` consent is required → `403 CONSENT_REQUIRED {"purpose": "LOCATION_MATCHING"}`. The server sets `base_location` (point or centroid), `display_location` (snapped to 0.005°) and `location_precision`.
5. `photo_media_id` must be owned, `PROFILE_PHOTO`, `READY` → `MEDIA_NOT_OWNED` / `MEDIA_WRONG_KIND` / `MEDIA_NOT_READY`.
6. `preferences.min_duration_days ≤ max_duration_days` → `END_BEFORE_START`.
7. `voice_extraction_id` (if given) must be the caller's extraction in `SUCCEEDED`; the server sets `source = VOICE_ASSISTED`. The voice document itself is marked confirmed only by §14.3.
8. Saving never changes `publication_state`. If the profile is `PUBLISHED`, the new values are live immediately (the profile is not versioned like jobs); if a required field is now missing the request fails with `422 PROFILE_INCOMPLETE` instead of silently unpublishing.

**Response:** `201` (created) or `200` (replaced), body `OwnerWorkerProfile`.
**Errors:** `403 CONSENT_REQUIRED`, `404 WORKER_NOT_FOUND`, `409 STALE_VERSION`, `422 VALIDATION_FAILED`, `422 PROFILE_INCOMPLETE`.

### 13.3 PATCH /worker/profile

Change some fields. Same field models as §13.2, all optional; `expected_version` required. Lists (`trades`, `skills`) are replaced whole when present. Same rules and errors as §13.2. **Response `200`:** `OwnerWorkerProfile`. PROF-001, PROF-002, PROF-006, PROF-013.

### 13.4 POST /worker/profile/publish

Make the profile discoverable.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | ✓ | – | – | PROF-003, PROF-004, PROF-005 | `worker_profiles`, `consent_records`, `users`, `background_jobs` (`worker.profile_published`, `analytics.track`) |

Body: `{ "expected_version": 4 }`.

**Rules**

1. State `DRAFT` or `PAUSED` → `PUBLISHED`. `PUBLISHED` → replay-safe `200` without change. `SUSPENDED` → `409 INVALID_STATE_TRANSITION`.
2. Phone verified (`users.phone_verified_at`), display name, locality, radius, one primary trade with experience → otherwise `422 PROFILE_INCOMPLETE` with `fields` listing each missing path (PROF-003).
3. `PROFILE_PUBLICATION` consent current → `403 CONSENT_REQUIRED {"purpose": "PROFILE_PUBLICATION"}`.

**Response `200`:** `OwnerWorkerProfile` with `publication_state: "PUBLISHED"`.

### 13.5 POST /worker/profile/pause and /resume

`pause`: `PUBLISHED` → `PAUSED` (hidden from search, feed and dispatch; existing assignments continue). `resume`: `PAUSED` → `PUBLISHED` with the same checks as publish. Body `{ "expected_version": n }`. **Response `200`:** `OwnerWorkerProfile`. **Errors:** `409 INVALID_STATE_TRANSITION`, `422 PROFILE_INCOMPLETE`, `403 CONSENT_REQUIRED`. PROF-006.

### 13.6 GET /worker/profile/preview

Returns exactly the `PublicWorkerProfile` (§17.2) that a hirer would see, built by the same serializer, with `distance` computed from the worker's own locality centroid (PROF-005). Works in `DRAFT` too, so the worker can check before publishing.

### 13.7 GET /worker/availability **[NEW]**

```python
class AvailabilityOut(BaseModel):
    available_now: bool                         # available_now_until > now
    available_now_until: datetime | None
    weekly_schedule: dict[Literal["mon","tue","wed","thu","fri","sat","sun"], list[tuple[str, str]]]
    status_note: str | None
    next_window_start: datetime | None          # computed: next schedule window (drives "available soon")
    version: int
```

### 13.8 PUT /worker/availability

Turn "available now" on/off and set the weekly schedule.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | – (replace by nature) | – | – | PROF-011, PROF-012, SRCH-008 | `worker_availability`, `background_jobs` (`worker.availability_changed`) |

```python
class AvailabilityIn(BaseModel):
    expected_version: int = Field(ge=1)
    available_now: bool
    available_for_hours: int | None = Field(default=None, ge=1, le=12)   # default 4 (AVAILABLE_NOW_DEFAULT_HOURS)
    weekly_schedule: dict[str, list[tuple[str, str]]] = Field(default_factory=dict)
    status_note: str | None = Field(default=None, max_length=120)
```

**Rules:** schedule keys `mon`…`sun`; times `HH:MM`; `start < end`; windows in a day must not overlap (`OVERLAPS`); at most 4 windows per day. `available_now = true` sets `available_now_until = now + hours` and enqueues the expiry job; `false` sets it to `NULL`. Available-now is refused while the profile is not `PUBLISHED` → `422 {"available_now": "PROFILE_NOT_PUBLISHED"}` (nobody could see it).
**Response `200`:** `AvailabilityOut`.

### 13.9 GET /worker/unavailable-ranges **[NEW]**

`{ "items": [ { "id", "kind": "AVAILABLE" | "UNAVAILABLE", "starts_at", "ends_at" } ] }`, future ranges only, sorted by `starts_at`.

### 13.10 PUT /worker/unavailable-ranges

Replace the set of future date ranges (PROF-011).

```python
class DateRangeIn(BaseModel):
    kind: Literal["AVAILABLE", "UNAVAILABLE"]
    starts_at: datetime
    ends_at: datetime

class RangesIn(BaseModel):
    items: list[DateRangeIn] = Field(max_length=50)
```

**Rules:** `ends_at > starts_at` (`END_BEFORE_START`); `ends_at` in the future (`IN_PAST`); no overlaps between items (`OVERLAPS`; also enforced by the `EXCLUDE` constraint, whose violation maps to the same code); max range length 365 days. Past ranges are kept as they are. **Response `200`:** the GET body.

### 13.11 GET /worker/portfolio

All the worker's portfolio items, including hidden ones with their `moderation_state` (owner projection). Not paginated (max 12).

```python
class PortfolioItemOut(BaseModel):
    id: UUID
    media: MediaOut
    trade_code: str | None
    caption: str | None
    source: Literal["SELF_DECLARED", "PLATFORM_ASSIGNMENT"]   # label shown on the card (PROF-010)
    assignment_id: UUID | None
    sort_order: int
    moderation_state: Literal["VISIBLE", "HIDDEN", "REMOVED"]
    created_at: datetime
```

### 13.12 POST /worker/portfolio

Add a photo of past work.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | ✓ | `upload` | – | PROF-007, PROF-008, PROF-010 | `portfolio_items`, `media_objects`, `assignments` (read) |

```python
class PortfolioItemIn(BaseModel):
    media_id: UUID
    trade_code: str | None = None
    caption: str | None = Field(default=None, max_length=200)
    assignment_id: UUID | None = None      # only for a COMPLETED assignment where the caller was the worker
```

**Rules:** media owned, kind `PORTFOLIO`, state `READY` (`409 MEDIA_NOT_READY` while `PROCESSING`); at most 12 non-removed items → `422 {"_": "MAX_ITEMS"}`; `assignment_id` given → must be the caller's `COMPLETED` assignment, and the item gets `source = PLATFORM_ASSIGNMENT`, otherwise `SELF_DECLARED`. The client cannot choose `source`. `sort_order` = next free slot.
**Response `201`:** `PortfolioItemOut`.

### 13.13 PATCH /worker/portfolio/{item_id} **[NEW]**

Edit `caption`, `trade_code`, `sort_order` (0–11; other items shift). `REMOVED` items cannot be edited (`409 INVALID_STATE_TRANSITION`). **Response `200`.** PROF-008.

### 13.14 DELETE /worker/portfolio/{item_id}

Deletes the item and schedules deletion of the media object. **Response `204`.** Removed-by-moderator items can also be deleted by the owner.

### 13.15 GET /worker/work-history **[NEW]**

Self-declared prior work without photos (PROF-007, DB §5.5 `worker_work_history`).

```python
class WorkHistoryOut(BaseModel):
    id: UUID
    trade_code: str
    title: str
    description: str | None
    employer_label: str | None
    start_year: int | None
    end_year: int | None
    is_self_declared: Literal[True] = True        # always labelled (PROF-010)
    moderation_state: Literal["VISIBLE", "HIDDEN", "REMOVED"]
```

`{ "items": [WorkHistoryOut, …] }` (max 20, not paginated).

### 13.16 POST /worker/work-history **[NEW]**

```python
class WorkHistoryIn(BaseModel):
    trade_code: str
    title: str = Field(min_length=3, max_length=100)
    description: str | None = Field(default=None, max_length=300)
    employer_label: str | None = Field(default=None, max_length=60)
    start_year: int | None = Field(default=None, ge=1970, le=2100)
    end_year: int | None = Field(default=None, ge=1970, le=2100)
```

**Rules:** `end_year ≥ start_year`; neither in the future beyond the current year; max 20 entries → `MAX_ITEMS`. Idempotency ✓. **Response `201`:** `WorkHistoryOut`.

### 13.17 PATCH and DELETE /worker/work-history/{entry_id} **[NEW]**

PATCH: any field of §13.16, optional. DELETE: `204`. `REMOVED` entries cannot be edited.

---

## 14. Voice onboarding endpoints

Module `voice`. The extraction document lives in MongoDB `voice_extractions` (DB §6.3); the audio is a `media_objects` row in PostgreSQL and a MinIO object; the transcript is never stored. Pipeline in SAD §18.10; UI states in SAD §12.15.

### 14.1 POST /worker/voice-extractions

Start extracting profile fields from a recording.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | ✓ | `voice_extraction` | – | VOICE-001, VOICE-002, VOICE-007 | `consent_records`, `media_objects`, *(Mongo)* `voice_extractions` (insert), `background_jobs` (`voice.transcribe`, queue `voice`) |

```python
class VoiceExtractionIn(BaseModel):
    audio_media_id: UUID
    language_hint: Literal["hi", "en"] = "hi"
```

**Rules**

1. `VOICE_PROCESSING` consent with the current notice version → `403 CONSENT_REQUIRED {"purpose": "VOICE_PROCESSING"}`.
2. Media owned, kind `VOICE_AUDIO`, state `READY` → `422 {"audio_media_id": "MEDIA_NOT_OWNED" | "MEDIA_WRONG_KIND"}` / `409 MEDIA_NOT_READY`.
3. The same audio cannot start two extractions → `409 INVALID_STATE_TRANSITION`.
4. Voice queue deeper than `VOICE_QUEUE_MAX` (default 20) → `503 SERVICE_OVERLOADED` with `Retry-After` (SAD §21.7). The UI offers the manual form.
5. Write order (DB §9.3, Pattern B): commit the `background_jobs` row and the media `delete_after` in PostgreSQL first, then insert the MongoDB document with the same `_id`. If the MongoDB insert fails the API returns `503 DEPENDENCY_UNAVAILABLE {"dependency": "mongo"}` and the job handler, finding no document, exits; the audio is deleted by its retention timer.

**Response `202`:** `VoiceExtractionOut` (§14.2) with `status: "PENDING"`, `Location: /api/v1/worker/voice-extractions/{id}`.

### 14.2 GET /worker/voice-extractions/{extraction_id}

Poll every 2 s, give up after 90 s (SAD §12.15).

```python
class ProposedValue(BaseModel, Generic[T]):
    value: T | None                     # None = not found or confidence < 0.6 (VOICE-005)
    confidence: float | None
    heard_as: str | None = None         # what the system heard, shown as a hint

class ProposedLocality(ProposedValue[str]):
    locality_id: UUID | None = None

class ProposedProfileFields(BaseModel):
    display_name: ProposedValue[str] | None
    primary_trade: ProposedValue[str] | None
    skills: ProposedValue[list[str]] | None
    experience_years: ProposedValue[int] | None
    locality_text: ProposedLocality | None
    service_radius_km: ProposedValue[float] | None
    expected_daily_wage_paise: ProposedValue[int] | None
    availability: ProposedValue[dict] | None

class VoiceExtractionOut(BaseModel):
    id: UUID
    status: Literal["PENDING", "TRANSCRIBING", "EXTRACTING", "SUCCEEDED", "FAILED", "ABANDONED"]
    proposed_fields: ProposedProfileFields | None     # only when SUCCEEDED
    missing_fields: list[str]                         # ask as follow-up questions (Report §4.5)
    failure_code: Literal["AUDIO_UNREADABLE", "STT_FAILED", "EXTRACTION_INVALID",
                          "TIMEOUT", "CONSENT_WITHDRAWN"] | None
    processor: str                                    # from consent: "Workly server (local Whisper)"
    allowed_actions: list[Literal["CONFIRM", "ABANDON"]]
    confirmed_at: datetime | None
    created_at: datetime
    updated_at: datetime
```

```json
{ "id": "0193a4c0-0a00-7b11-9f00-aa11bb22cc33", "status": "SUCCEEDED",
  "proposed_fields": {
    "display_name": { "value": "Ramesh Kumar", "confidence": 0.92, "heard_as": null },
    "primary_trade": { "value": "mason", "confidence": 0.88, "heard_as": "mistri" },
    "skills": { "value": null, "confidence": null, "heard_as": null },
    "experience_years": { "value": 12, "confidence": 0.9, "heard_as": "barah saal" },
    "locality_text": { "value": "Rohtak", "confidence": 0.85, "heard_as": null,
                       "locality_id": "0193a000-0000-7000-8000-0000000000b1" },
    "service_radius_km": { "value": 25, "confidence": 0.8, "heard_as": "pachees kilometre" },
    "expected_daily_wage_paise": { "value": 90000, "confidence": 0.86, "heard_as": "nine hundred" },
    "availability": { "value": null, "confidence": null, "heard_as": null } },
  "missing_fields": ["skills", "availability"], "failure_code": null,
  "processor": "Workly server (local Whisper)", "allowed_actions": ["CONFIRM", "ABANDON"],
  "confirmed_at": null, "created_at": "2026-12-02T09:00:00Z", "updated_at": "2026-12-02T09:00:21Z" }
```

Not the owner → `404 EXTRACTION_NOT_FOUND`. MongoDB down → `503 DEPENDENCY_UNAVAILABLE {"dependency": "mongo"}`; the UI falls back to the manual form (VOICE-009, QAS-06).

### 14.3 POST /worker/voice-extractions/{extraction_id}/confirm (DB §6.3)

Save the reviewed values as the worker's profile **draft**. Nothing is published (VOICE-003, VOICE-004).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W (owner) | ✓ | – | – | VOICE-003, VOICE-004, VOICE-005 | *(Mongo)* `voice_extractions` (`confirmed_at`, `expire_at`), `worker_profiles` and children (via the §13.2 use case) |

**Request:** `WorkerProfileIn` (§13.2), i.e. the values **as the worker edited them**, not the raw proposals. The server never copies a proposal it was not sent.

**Rules:** extraction `SUCCEEDED` and not yet confirmed → else `409 INVALID_STATE_TRANSITION`. Runs the same use case and validation as `PUT /worker/profile` with `voice_extraction_id` set; after the PostgreSQL commit, sets `confirmed_at` and `expire_at = now + 30 d` on the MongoDB document (if that update fails it is retried by `mongo.reconcile`; the profile is already saved).
**Response `200`:** `OwnerWorkerProfile` (`publication_state` unchanged, normally `DRAFT`).

### 14.4 POST /worker/voice-extractions/{extraction_id}/abandon

Cancel; deletes pending audio (VOICE-008). Any non-final status → `ABANDONED`; enqueues `voice.delete_audio`. Already final → `200` with current state (idempotent). **Response `200`:** `VoiceExtractionOut`.

---

## 15. Demand profile endpoints

Module `demand`. Table `demand_profiles` (DB §5.6). Created automatically when the `DEMAND` capability is added [API-D06].

### 15.1 GET /demand/profile **[NEW]**

```python
class OwnerDemandProfile(BaseModel):
    user_id: UUID
    display_name: str
    account_kind: Literal["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"]
    business_name: str | None
    locality: LocalityRef | None
    phone_verified: bool
    rating: RatingSummary              # as hirer
    public_preview: PublicDemandSummary  # what workers see (TRUST-008)
    version: int
```

### 15.2 PUT /demand/profile **[NEW]**

```python
class DemandProfileIn(BaseModel):
    expected_version: int = Field(ge=1)
    display_name: str = Field(min_length=2, max_length=60)
    account_kind: Literal["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"]
    business_name: str | None = Field(default=None, max_length=100)
    locality_id: UUID | None = None
```

`business_name` is required when `account_kind` is `CONTRACTOR` or `EMPLOYER` → `422 {"business_name": "REQUIRED"}` **[API-A07]**. **Response `200`:** `OwnerDemandProfile`.

---
## 16. Job endpoints

Module `jobs`. Tables: `jobs`, `job_revisions`, `job_positions`, `job_media`, plus `dispatch_rounds`/`offers` (hiring, for Instant dispatch), `background_jobs`. One job has one or more positions; each position has its own trade, openings and pay (JOB-006, SAD §13.10).

**Demand-type rules** (DB §5.7, `jobs/domain.py::validate_for_publication`, QAS-08):

| Rule | Instant | Project | Employment |
|---|---|---|---|
| Positions | exactly 1, `openings = 1` | 1–10 | 1–10 |
| `arrive_within_min` | required: 30, 60 or 120 | not allowed | not allowed |
| `start_at` | optional (defaults to now) | required, future | optional (joining date) |
| `duration_days` | not allowed | required, 1–365 | not allowed |
| `employment_type` | not allowed | not allowed | required: `FULL_TIME`, `PART_TIME`, `CONTRACT` |
| `pay.unit` | `HOUR`, `DAY`, `JOB` | `DAY`, `JOB` | `MONTH` |
| Expiry after publish | 2 h (`INSTANT_JOB_TTL_MIN`) | `expires_in_days`, default 14, max 30, never after `start_at` | `expires_in_days`, default 30, max 60 **[API-A08]** |
| Matching after publish | Dispatch (top 5, SAD §13.7) | Notify top 20 eligible workers; applications | Same as Project |

### 16.1 GET /jobs

Two modes on one path (SAD Appendix C):

- **Worker feed** (caller has `WORKER`, no `owner` parameter): open positions ranked for the worker (SAD §15.12, context `JOB_FEED`).
- **Owner list** (`owner=me`, caller has `DEMAND`): the caller's own jobs.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W (feed) / D (`owner=me`) | – | `search` (feed only) | – | SRCH-002, SRCH-005, SRCH-007, SRCH-010, SRCH-012, JOB-011 | `jobs`, `job_positions`, `worker_*` (caller), `reputation_aggregates` (owners), `blocks`, *(Mongo)* `match_events` (insert) |

**Feed query parameters**

| Param | Type | Default | Rule |
|---|---|---|---|
| `demand_type` | enum, repeatable | all | |
| `trade` | code, repeatable | the worker's trades | Must be one of the worker's trades |
| `radius_km` | 1–50 | worker's `service_radius_km` | Cannot exceed the worker's radius |
| `start_from`, `start_to` | timestamp | none | `start_to > start_from` |
| `min_duration_days`, `max_duration_days` | 1–365 | none | Project only |
| `min_pay_paise` + `pay_unit` | int + enum | none | Both or neither |
| `limit`, `cursor` | | 20 | §3.5 |

**Owner query parameters:** `owner=me` (required for this mode), `status` (repeatable), `demand_type`, `limit`, `cursor`.

**Response `200` (feed):** `Page[JobFeedCard]`

```python
class PositionSummary(BaseModel):
    id: UUID
    trade_code: str
    required_skills: list[str]
    openings: int
    openings_left: int
    min_experience_years: int
    pay: Money
    pay_negotiable: bool
    benefits: dict[str, Literal["PROVIDED", "NOT_PROVIDED"]]
    status: PositionStatus

class PublicJobSummary(BaseModel):
    """SAD §20.10: no address, no exact point."""
    id: UUID
    demand_type: DemandType
    title: str
    locality: LocalityRef
    display_point: DisplayPoint
    distance: Distance | None
    start_at: datetime | None
    arrive_within_min: int | None
    duration_days: int | None
    employment_type: str | None
    status: JobStatus
    published_at: datetime
    expires_at: datetime
    owner: PublicDemandSummary
    cover_photo_url: str | None

class JobFeedCard(BaseModel):
    job: PublicJobSummary
    position: PositionSummary        # one card per matching position
    match: MatchInfo                 # worker-side components (SAD §15.12); R = owner's hirer reputation
    my_status: Literal["NONE", "APPLIED", "OFFERED", "ASSIGNED"]
    allowed_actions: list[Literal["APPLY"]]
```

**Response `200` (owner):** `Page[OwnerJobListItem]` with `id`, `title`, `demand_type`, `status`, `dispatch_status`, `positions` (`PositionSummary` + `application_counts` by status), `published_at`, `expires_at`, `allowed_actions`, `version`.

**Errors:** `422 {"trade": "NOT_YOUR_TRADE"}`, `422 {"radius_km": "TOO_LARGE"}`, `404 WORKER_NOT_FOUND` (feed before the profile exists), `400 INVALID_CURSOR`.

### 16.2 POST /jobs

Create a draft (JOB-001). Nothing is visible to workers until publish.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D | ✓ | `job_create` | – | JOB-001, JOB-003…JOB-006, JOB-012, JOB-014 | `jobs` (`DRAFT`), `job_positions`, `job_media`, `media_objects`, `localities`, `consent_records` |

```python
class PositionIn(BaseModel):
    id: UUID | None = None                      # PATCH only: keep an existing position
    trade_code: str
    required_skills: list[str] = Field(default_factory=list, max_length=10)
    openings: int = Field(ge=1, le=100)
    min_experience_years: int = Field(default=0, ge=0, le=60)
    pay: Money
    pay_negotiable: bool = False
    benefits: dict[Literal["food", "accommodation", "transport"],
                   Literal["PROVIDED", "NOT_PROVIDED"]] = Field(default_factory=dict)

class JobIn(BaseModel):
    demand_type: DemandType
    title: str = Field(min_length=5, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    location: LocationInput
    address_line: str | None = Field(default=None, max_length=200)   # shown only to confirmed participants
    search_radius_km: float = Field(default=10, ge=1, le=50)
    start_at: datetime | None = None
    arrive_within_min: Literal[30, 60, 120] | None = None
    duration_days: int | None = Field(default=None, ge=1, le=365)
    employment_type: Literal["FULL_TIME", "PART_TIME", "CONTRACT"] | None = None
    expires_in_days: int | None = Field(default=None, ge=1, le=60)
    positions: list[PositionIn] = Field(min_length=1, max_length=10)
    media_ids: list[UUID] = Field(default_factory=list, max_length=4)    # [API-D07]
```

```json
{ "demand_type": "PROJECT", "title": "House renovation: bricklayers and helpers",
  "description": "Ground floor extension, 2 rooms. Food provided at site.",
  "location": { "locality_id": "0193a000-0000-7000-8000-0000000000b1" },
  "address_line": "Near Shiv Mandir, Model Town", "search_radius_km": 15,
  "start_at": "2026-12-10T02:30:00Z", "duration_days": 45, "expires_in_days": 7,
  "positions": [
    { "trade_code": "mason", "required_skills": ["brickwork"], "openings": 3, "min_experience_years": 2,
      "pay": { "amount_paise": 90000, "currency": "INR", "unit": "DAY" }, "benefits": { "food": "PROVIDED" } },
    { "trade_code": "helper", "openings": 2,
      "pay": { "amount_paise": 55000, "currency": "INR", "unit": "DAY" }, "benefits": { "food": "PROVIDED" } } ],
  "media_ids": [] }
```

**Rules:** at create time only shape and per-field rules are checked (a draft may be incomplete in demand-type terms, e.g. missing `duration_days`); trade/skill/locality codes must exist; `media_ids` owned, `JOB_PHOTO`, `READY`; device `point` needs `LOCATION_MATCHING` consent. The full demand-type table is enforced at publish (§16.5). The response includes `warnings` with `DUPLICATE_JOB` when the caller created a job with the same title and locality in the last 24 hours (JOB-014; a warning, not an error).

**Response `201`:** `OwnerJobDetail` (§16.3) + `"warnings": []`.

### 16.3 GET /jobs/{job_id}

The projection depends on who is asking (SAD §20.10):

| Caller | Projection | Extra fields |
|---|---|---|
| Owner | `OwnerJobDetail` | everything: `address_line`, exact `point`, positions with application counts, revisions list, `dispatch_status`, `allowed_actions`, `version` |
| Worker with a `CONFIRMED`/`IN_PROGRESS`/`COMPLETION_PENDING`/`COMPLETED` assignment on it | `ParticipantJobDetail` | `address_line`, exact map `point`, own assignment ID |
| Any other signed-in user, job `OPEN`/`PARTIALLY_FILLED` (or caller has an application/offer on it) | `WorkerJobDetail` | `PublicJobSummary` + `description`, all positions, photos, `my_status` per position, `allowed_actions` per position |
| Anyone else (draft, closed and unrelated, blocked) | — | `404 JOB_NOT_FOUND` |

```python
class RevisionSummary(BaseModel):
    id: UUID
    revision_no: int
    is_material_change: bool
    change_summary: str | None
    created_at: datetime

class OwnerJobDetail(BaseModel):
    id: UUID
    demand_type: DemandType
    status: JobStatus
    dispatch_status: Literal["ACTIVE", "FILLED", "FALLBACK", "CANCELLED"] | None
    title: str
    description: str | None
    locality: LocalityRef
    point: DisplayPoint                  # exact point: owner only
    address_line: str | None
    search_radius_km: float
    start_at: datetime | None
    end_at: datetime | None
    arrive_within_min: int | None
    duration_days: int | None
    employment_type: str | None
    positions: list[OwnerPosition]       # PositionSummary + application_counts + assignment_counts
    photos: list[MediaOut]
    current_revision: RevisionSummary | None
    revisions: list[RevisionSummary]
    published_at: datetime | None
    expires_at: datetime | None
    reposted_from_id: UUID | None
    cancel_reason: str | None
    allowed_actions: list[str]           # §3.9
    version: int
    created_at: datetime
    updated_at: datetime
```

No rate limit on this route: it is the target of notification links and the owner's dashboard.

### 16.4 PATCH /jobs/{job_id}

Edit a draft freely; edit a published job under revision rules (JOB-007, JOB-008, JOB-009).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (owner) | – (`expected_version` protects it) | – | – | JOB-007, JOB-008, JOB-009, JOB-012 | `jobs`, `job_positions`, `job_revisions` (insert when published), `job_media`, `assignments` (pending), `background_jobs` (`notifications.send`) |

**Request:** `JobPatchIn` = every field of `JobIn` optional, minus `demand_type` (cannot change), plus `expected_version` (required) and `change_summary` (`str`, 5–300 chars, required for a material change of a published job).

**Rules for a published job (`OPEN`, `PARTIALLY_FILLED`, `FILLED`)**

1. Instant jobs cannot be edited after publish → `409 INVALID_STATE_TRANSITION` (cancel and repost instead; the 2-hour lifetime makes edits pointless) **[API-A09]**.
2. A position's `trade_code` cannot change; positions with applications, offers or assignments cannot be removed → `422 {"positions[1]": "HAS_ACTIVITY"}`. `openings` cannot go below `filled_count` → `422 {"positions[0].openings": "BELOW_FILLED"}`.
3. **Material** fields: `pay`, `pay_negotiable`, `benefits`, `required_skills`, `min_experience_years`, `openings`, `start_at`, `duration_days`, `employment_type`, `location`, `address_line`. Changing any of them inserts a new `job_revisions` row (`is_material_change = true`, `change_summary`), moves `current_revision_id`, and:
   - `PENDING_CONFIRMATION` assignments move to the new revision (the worker has not agreed yet and will see `change_summary` on the confirm screen);
   - `CONFIRMED` and later assignments keep their `terms_revision_id` (JOB-009) and both participants get a notification that new terms apply to new hires only;
   - applicants (`SUBMITTED`, `SHORTLISTED`) and invitees with `SENT` offers are notified (JOB-008).
4. Non-material fields (`title`, `description`, `media_ids`, `search_radius_km`, `expires_in_days` within limits) are updated in place and also recorded as a revision with `is_material_change = false`.
5. `CLOSED`, `EXPIRED`, `CANCELLED`, `COMPLETED`, `IN_PROGRESS`, `SUSPENDED` → `409 INVALID_STATE_TRANSITION`.

**Response `200`:** `OwnerJobDetail`. **Errors:** `409 STALE_VERSION`, `409 INVALID_STATE_TRANSITION`, `422 VALIDATION_FAILED`.

### 16.5 POST /jobs/{job_id}/publish

Validate fully and open the job (JOB-002). For Instant jobs this also starts dispatch (SAD §13.7).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (owner) | ✓ | `job_create` | – | JOB-002, JOB-003, JOB-010, HIRE-004 (dispatch offers), SRCH-003 | `jobs`, `job_revisions` (revision 1), `job_positions`, `dispatch_rounds`, `offers`, `background_jobs` (`job.published`, `job.expire`, `dispatch.round_timeout`, `notifications.send`, `analytics.track`), *(Mongo)* `match_events` (`DISPATCH`) |

Body: `{ "expected_version": 2 }`.

**Rules**

1. State must be `DRAFT` → else `409 INVALID_STATE_TRANSITION` (already published: the idempotency replay returns the first response).
2. Full validation with the demand-type table above. All problems are returned at once → `422 JOB_INCOMPLETE` with `fields`, e.g. `{"duration_days": "REQUIRED", "positions[0].pay.unit": "PAY_UNIT_NOT_ALLOWED"}`.
3. `start_at` (if given) must be in the future, except Instant where it defaults to now.
4. Demand profile exists and the owner's phone is verified (always true after OTP sign-in).
5. In one transaction: revision 1, `status = OPEN`, `published_at`, `expires_at`, `end_at`, outbox jobs.
6. **Instant:** in the same transaction, `matching.top_candidates_for_dispatch(position, limit=5, radius=search_radius_km)`; insert `dispatch_round` #1 and up to 5 offers (`SENT`, `expires_at = now + 10 min`, `dispatch_round_id` set, `sent_by` null); `dispatch_status = ACTIVE`. If no worker is eligible, round 1 is still created with zero offers and immediately timed out by its job, which widens the radius (round 2) or sets `FALLBACK`.

**Response `200`:** `OwnerJobDetail` plus, for Instant, `dispatch: DispatchOut` (§16.9).

**Errors:** `409 INVALID_STATE_TRANSITION`, `422 JOB_INCOMPLETE`, `429 RATE_LIMITED`.

### 16.6 POST /jobs/{job_id}/close

Stop accepting responses; existing assignments continue (JOB-007). `OPEN`/`PARTIALLY_FILLED` → `CLOSED`; positions → `CLOSED`; open applications → `EXPIRED`; `SENT` offers → `CANCELLED` (`OWNER_CANCELLED`); Instant dispatch → `CANCELLED`. Body `{ "expected_version": n }`. **Response `200`:** `OwnerJobDetail`. **Errors:** `409 INVALID_STATE_TRANSITION`.

### 16.7 POST /jobs/{job_id}/cancel

Cancel the job and all its open work (SAD §13.9).

```python
class JobCancelIn(BaseModel):
    expected_version: int
    reason: Literal["JOB_NO_LONGER_NEEDED", "FOUND_OTHER_WORKER", "TERMS_CHANGED", "OTHER"]
    note: str | None = Field(default=None, max_length=300)
```

**Rules:** allowed from `DRAFT`, `OPEN`, `PARTIALLY_FILLED`, `FILLED`. Not allowed once any assignment is `IN_PROGRESS` → `409 INVALID_STATE_TRANSITION` (cancel that assignment first, which counts as a late cancellation). Pending and confirmed assignments → `CANCELLED` (`JOB_CANCELLED`), each with an `assignment_events` row and a notification; confirmed ones less than 24 h before start are flagged `is_late_cancellation` on the owner (SAD §13.11). **Response `200`:** `OwnerJobDetail`.

### 16.8 POST /jobs/{job_id}/repost

Copy a `CLOSED`, `EXPIRED` or `CANCELLED` job into a new `DRAFT` with `reposted_from_id` set (JOB-007). The copy takes the current revision's content; dates in the past are cleared. **Response `201`:** the new `OwnerJobDetail`, `Location` header. **Errors:** `409 INVALID_STATE_TRANSITION`, `429 RATE_LIMITED`.

### 16.9 GET /jobs/{job_id}/dispatch

Status of Instant dispatch for the "radar" screen (SAD §12.8, §12.10). The client polls every 5 s while `dispatch_status = ACTIVE`.

```python
class DispatchOfferOut(BaseModel):
    offer_id: UUID
    worker: WorkerCard
    match: MatchInfo
    status: OfferStatus
    responded_at: datetime | None

class DispatchRoundOut(BaseModel):
    round_no: Literal[1, 2]
    radius_km: float
    status: Literal["ACTIVE", "FILLED", "TIMED_OUT", "CANCELLED"]
    expires_at: datetime
    offers: list[DispatchOfferOut]

class DispatchOut(BaseModel):
    job_id: UUID
    dispatch_status: Literal["ACTIVE", "FILLED", "FALLBACK", "CANCELLED"]
    rounds: list[DispatchRoundOut]
    assignment_id: UUID | None          # set when someone accepted
    fallback: FallbackOut | None        # when FALLBACK: next step hints

class FallbackOut(BaseModel):
    ranked_search_path: str             # "/api/v1/workers/search?position_id=…" to invite individuals
    applications_count: int
```

**Errors:** `404 JOB_NOT_FOUND` (not owner), `409 INVALID_STATE_TRANSITION {"current_status": "…"}` when the job is not Instant.

### 16.10 GET /jobs/{job_id}/applications

The candidate screen: applicants for one position, ranked (SAD §13.10).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (owner) | – | – | – | HIRE-003, SRCH-007 | `applications` (`ix_applications_position`), `worker_*`, `reputation_aggregates`, `verification_records`, `blocks` |

Query: `position_id` (required when the job has more than one position, else defaults to the only one → `422 {"position_id": "REQUIRED"}`), `status` (repeatable; default `SUBMITTED`, `SHORTLISTED`, `SELECTED`), `limit`, `cursor`.

```python
class ApplicantCard(BaseModel):
    application_id: UUID
    status: ApplicationStatus
    message: str | None
    worker: WorkerCard
    match: MatchInfo                    # score frozen at apply time (applications.match_score); components recomputed
    applied_at: datetime
    allowed_actions: list[Literal["SHORTLIST", "REJECT", "SELECT"]]
    version: int
```

Sorted by `match_score DESC, created_at ASC, id ASC`. Blocked applicants are left out. **Response `200`:** `Page[ApplicantCard]`.

---

## 17. Search and matching endpoints

Module `matching` (read-only over other modules' tables, SAD §9.6). Ranking formula, hard filters and explanation codes are SAD §15.8–§15.13; this section is only the contract. Every ranked call writes one `match_events` document to MongoDB with a 200 ms timeout; if that write fails the response is still returned with `match_event_id: null` (DB §6.4).

### 17.1 GET /workers/search

Ranked workers for a hirer (SRCH-001, SRCH-003, SRCH-004, SRCH-007…SRCH-012).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D | – | `search` | – | SRCH-001, SRCH-003, SRCH-004, SRCH-006…SRCH-012, TRUST-010 | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `worker_unavailable_ranges`, `reputation_aggregates`, `verification_records`, `blocks`, `assignments`, `users`, `localities`, `match_configs`, *(Mongo)* `match_events` (`WORKER_SEARCH`) |

**Query parameters**

| Param | Type | Default | Rule |
|---|---|---|---|
| `position_id` | UUID | – | Rank for one of the caller's positions. When given, trade, skills, experience, pay, location, radius and dates come from the position and must **not** be repeated (`422 {"trade": "NOT_ALLOWED_WITH_POSITION"}`) |
| `trade` | code | – | Required without `position_id` |
| `skills` | code, repeat ≤ 10 | none | Must belong to `trade` |
| `locality_id` | UUID | – | One of `locality_id` or `lat`+`lng` is required without `position_id` |
| `lat`, `lng` | float | – | Used once for distance, never stored (SAD §20.11) |
| `radius_km` | 1–50 | 10 | |
| `availability` | `NOW`, `NOW_OR_SOON`, `ANY` | `ANY` | `NOW_OR_SOON` applies the Instant hard filter |
| `demand_type` | enum | `PROJECT` | Selects availability scoring (Instant vs scheduled) |
| `start_at`, `end_at` | timestamp | – | Scheduled overlap scoring; both or neither |
| `min_experience_years` | 0–60 | 0 | Hard filter when > 0 |
| `budget_paise` + `budget_unit` | int + `PayUnit` | – | Wage component; both or neither |
| `limit`, `cursor` | | 20 | Ranked cursor (§3.5) |

**Response `200`**

```python
class WorkerSearchResult(BaseModel):
    worker: WorkerCard
    match: MatchInfo

class WorkerSearchPage(Page[WorkerSearchResult]):
    match_event_id: UUID | None
    config_version: str
    widened_radius_hint_km: float | None    # set when < 5 results: a suggested larger radius
```

```json
{ "items": [
    { "worker": { "user_id": "0193a4a0-0000-7000-8000-0000000000a1", "display_name": "Rakesh S.",
                  "photo_url": null, "primary_trade": "plumber", "experience_years": 8,
                  "locality": { "id": "…", "name_en": "Sector 15, Gurugram", "name_hi": "सेक्टर 15, गुरुग्राम", "city": "Gurugram" },
                  "distance": { "km": 1.5, "label": "1.5 km" }, "availability": "NOW",
                  "expected_wage": { "amount_paise": 75000, "currency": "INR", "unit": "DAY" },
                  "rating": { "average": 4.8, "count": 12, "dimension_averages": {}, "completed_assignments": 14, "repeat_hire_count": 3 },
                  "badges": [ { "kind": "PHONE", "status": "VERIFIED", "is_mock": false, "evidence_type": "OTP", "decided_at": "2026-11-01T10:00:00Z", "expires_at": null } ] },
      "match": { "score": 89.0, "components": { "S": 30.0, "D": 21.5, "A": 15.0, "E": 8.0, "R": 9.5, "W": 5.0 },
                 "reasons": [ { "code": "SKILL_PRIMARY_FULL", "params": { "trade": "plumber" } },
                              { "code": "DISTANCE", "params": { "label": "1.5 km" } },
                              { "code": "AVAILABLE_NOW", "params": {} },
                              { "code": "RATING", "params": { "average": 4.8, "n": 12 } } ],
                 "match_event_id": "0193a4d1-1111-7aaa-8bbb-cccccccccc01", "config_version": "mc-2026-12-v1" } } ],
  "next_cursor": "eyJ2IjoxLCJrIjpbODkuMCwxLjQsIjAxOTNhNGEw…",
  "match_event_id": "0193a4d1-1111-7aaa-8bbb-cccccccccc01", "config_version": "mc-2026-12-v1",
  "widened_radius_hint_km": null }
```

**Rules:** hard filters (SAD §15.8) are never relaxed by a filter or sort parameter (SAD §15.7). The job owner, blocked users, suspended/deactivated users and unpublished profiles never appear. `TRUST-010`: verification badges are shown but never used as a filter. Regression test: SAD §15.10 (Report Table 5.1).

**Errors:** `422 VALIDATION_FAILED` (missing trade/location, unknown codes, skills not in trade), `404 POSITION_NOT_FOUND` (not the caller's), `400 INVALID_CURSOR`.

### 17.2 GET /workers/{user_id}

A worker's public profile (PROF-005).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – | `search` | – | PROF-005, PROF-010, PROF-014, TRUST-003, REV-011 | `worker_*`, `portfolio_items`, `worker_work_history`, `verification_records`, `reputation_aggregates`, `reviews` (latest 3), `blocks`, `assignments` |

Query: `position_id` (optional; adds `match` for that position if it belongs to the caller), `lat`/`lng` or `locality_id` (optional; for `distance`).

```python
class PublicWorkerProfile(BaseModel):
    """SAD §20.10 column 'PublicWorkerProfile'. Snapshot-tested to contain no phone/lat/lng/address (QAS-05)."""
    user_id: UUID
    display_name: str                  # "Ramesh K." [API-A03]
    bio: str | None
    photo_url: str | None
    locality: LocalityRef
    display_point: DisplayPoint
    distance: Distance | None
    service_radius_km: float
    trades: list[PublicWorkerTrade]    # trade, primary, experience, skill_level, expected wages, negotiable
    skills: list[str]
    preferences: WorkerPreferences
    availability: Literal["NOW", "SOON", "SCHEDULED", "BUSY"]
    badges: list[TrustBadge]
    rating: RatingSummary
    recent_reviews: list[PublicReview]           # 3 latest published (§19.4)
    portfolio: list[PublicPortfolioItem]         # VISIBLE only, with source label
    work_history: list[PublicWorkHistory]        # VISIBLE only, "Self-declared" label
    member_since: date
    match: MatchInfo | None
```

A counterparty on a `CONFIRMED`+ assignment receives the same projection with the full `display_name` (`WorkerParticipantView`); the phone is still only available through `/assignments/{id}/contact`.

**Errors:** `404 WORKER_NOT_FOUND` (no profile, not published, suspended, deactivated, or blocked either way).

### 17.3 POST /matching/preview

How many workers would be eligible for a draft position, before publishing (helps the hirer adjust radius or pay).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D | – (no side effects except telemetry) | `search` | – | SRCH-003, JOB-002 | same reads as §17.1; *(Mongo)* `match_events` (`PREVIEW`) |

**Request:** either `{ "job_id": "…", "position_id": "…" }` for a saved draft, or an inline `PositionIn` plus `demand_type`, `location`, `search_radius_km`, `start_at`, `duration_days`.

**Response `200`**

```python
class MatchPreviewOut(BaseModel):
    eligible_count: int                 # capped at 500 (candidate_limit)
    available_now_count: int            # Instant only
    available_soon_count: int
    top_score: float | None
    hints: list[Literal["WIDEN_RADIUS", "RAISE_PAY", "REDUCE_EXPERIENCE", "REMOVE_SKILLS"]]
    config_version: str
```

### 17.4 GET /matching/explanations/{match_event_id}/{user_id}

Full breakdown for one worker in one ranked result (SRCH-007, QAS-12).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (the event's requester) | – | – | – | SRCH-007, SRCH-009 | *(Mongo)* `match_events`, `match_configs` |

```python
class MatchExplanationOut(BaseModel):
    match_event_id: UUID
    config_version: str
    worker_user_id: UUID
    rank: int
    score: float
    components: MatchComponents
    weights: dict[str, float]           # from the config used
    inputs: dict[str, str | float | int | bool | None]
    #   {"distance_band": "1-3", "available": "NOW", "experience_years": 8,
    #    "review_count": 12, "smoothed_rating": 4.75, "prior": 4.0, "skills_matched": 2,
    #    "skills_required": 2, "is_primary_trade": true, "wage_within_budget": true}
    reasons: list[MatchReason]
```

**Errors:** `404 MATCH_EVENT_NOT_FOUND` (missing, expired after 180 days, or not the caller's), `404 WORKER_NOT_FOUND` (not in that event), `503 DEPENDENCY_UNAVAILABLE {"dependency": "mongo"}`.

---
## 18. Hiring endpoints: applications, offers, assignments

Module `hiring`. Tables: `applications`, `offers`, `dispatch_rounds`, `assignments`, `assignment_events`, plus `job_positions` (opening reservation through `jobs.public.reserve_opening`), `review_rights` (on completion), `reports` (no-show, dispute), `worker_availability` (Instant). State machines: SAD §13.9. Opening policy: SAD §13.8.

**Opening reservation, in one sentence:** selecting an application, accepting an offer, or winning an Instant dispatch runs one conditional `UPDATE job_positions … WHERE filled_count < openings` in the same transaction that creates the assignment; zero rows means `409 POSITION_ALREADY_FILLED` (HIRE-007, QAS-02).

**Every assignment state change** (§18.14–§18.19) is a sensitive route (§4.7), writes one `assignment_events` row (actor, actor kind, from, to, reason, note), enqueues notifications for the other participant, and returns the updated `AssignmentDetail`.

### 18.1 POST /positions/{position_id}/applications

Apply to a position (HIRE-001).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W | ✓ | `application_create` | – | HIRE-001, SRCH-007 | `applications` (insert), `job_positions`, `jobs`, `worker_profiles`, `blocks`, *(Mongo)* `match_events` (`APPLICATION`), `background_jobs` (`notifications.send`, `analytics.track`) |

```python
class ApplicationIn(BaseModel):
    message: str | None = Field(default=None, max_length=300)
```

**Rules (in order)**

1. Position exists and the job is visible to the caller → `404 POSITION_NOT_FOUND`.
2. Caller is not the job owner → `422 {"_": "OWN_RESOURCE"}`.
3. Worker profile `PUBLISHED` → `422 PROFILE_INCOMPLETE {"publication_state": "MUST_BE_PUBLISHED"}`.
4. Job `OPEN`/`PARTIALLY_FILLED` and position `OPEN`/`PARTIALLY_FILLED` → `409 JOB_NOT_OPEN` / `409 POSITION_ALREADY_FILLED`.
5. No block either way → `403 USER_BLOCKED`.
6. Worker holds the position's trade and meets `min_experience_years` → `422 {"_": "NOT_ELIGIBLE"}` with `fields.reason` `TRADE` or `EXPERIENCE` **[API-A10]**. Distance and availability are **not** hard requirements for applying (a worker may apply from outside the radius; they rank lower).
7. No active application (`uq_active_application`) → `409 ALREADY_APPLIED` with `fields.application_id`.
8. Compute the match score for this worker and position, store it in `applications.match_score` and the event ID in `match_event_id`.
9. Instant jobs: applying is the 13.3 fallback path, allowed only while `dispatch_status` is `FALLBACK` **[API-A11]**; during `ACTIVE` dispatch → `409 INVALID_STATE_TRANSITION {"current_status": "DISPATCH_ACTIVE"}`.

**Response `201`** (SAD §16.7)

```python
class ApplicationOut(BaseModel):
    id: UUID
    status: ApplicationStatus
    position_id: UUID
    job: PublicJobSummary
    position: PositionSummary
    message: str | None
    match: MatchInfo | None
    rejection_code: str | None
    assignment_id: UUID | None           # set once SELECTED
    allowed_actions: list[Literal["WITHDRAW"]]
    version: int
    created_at: datetime
    updated_at: datetime
```

```json
{ "id": "0193d000-…", "status": "SUBMITTED", "version": 1, "position_id": "7d1e…",
  "match": { "score": 84.2, "components": { "S": 30.0, "D": 20.0, "A": 15.0, "E": 8.0, "R": 8.2, "W": 3.0 },
             "reasons": [ { "code": "SKILL_PRIMARY_FULL", "params": {} }, { "code": "DISTANCE", "params": { "label": "2 km" } },
                          { "code": "EXPERIENCE", "params": { "years": 8, "trade": "mason" } } ],
             "match_event_id": "…", "config_version": "mc-2026-12-v1" },
  "allowed_actions": ["WITHDRAW"], "assignment_id": null }
```

### 18.2 GET /applications

The worker's own applications (`?mine=true` from SAD Appendix C is accepted and is the only mode).

Query: `status` (repeatable), `limit`, `cursor`. **Response `200`:** `Page[ApplicationOut]`. HIRE-002.

### 18.3 GET /applications/{application_id} **[NEW]**

Applicant sees `ApplicationOut`; the job owner sees `ApplicantCard` (§16.10). Anyone else → `404 APPLICATION_NOT_FOUND`. Needed for notification deep links.

### 18.4 POST /applications/{application_id}/withdraw

`SUBMITTED`/`SHORTLISTED` → `WITHDRAWN` (HIRE-002). A `SELECTED` application cannot be withdrawn here; the worker cancels the pending assignment instead (§18.18), which also withdraws the application (SAD §13.9). Body: `{ "expected_version": n }`. **Response `200`:** `ApplicationOut`. **Errors:** `409 INVALID_STATE_TRANSITION`.

### 18.5 POST /applications/{application_id}/shortlist and /reject

Owner triage (HIRE-003).

```python
class ShortlistIn(BaseModel):
    expected_version: int

class RejectIn(BaseModel):
    expected_version: int
    rejection_code: Literal["POSITION_FILLED", "SKILLS_MISMATCH", "TOO_FAR", "SCHEDULE_MISMATCH",
                            "CHOSE_ANOTHER", "OTHER"] | None = None   # safe feedback code (DB §5.8)
```

`shortlist`: `SUBMITTED` → `SHORTLISTED`. `reject`: `SUBMITTED`/`SHORTLISTED` → `REJECTED`; the worker is notified with the code only, never free text. **Response `200`:** `ApplicantCard`. **Errors:** `409 INVALID_STATE_TRANSITION`.

### 18.6 POST /applications/{application_id}/select

Select an applicant; reserve one opening; create a pending assignment (HIRE-003, HIRE-006, HIRE-007).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (owner), sensitive | ✓ | – | – | HIRE-003, HIRE-006, HIRE-007, HIRE-008 | `applications`, `job_positions` (reserve), `jobs` (status recompute), `assignments` (insert `PENDING_CONFIRMATION`), `assignment_events`, `blocks`, `background_jobs` |

Body: `{ "expected_version": 2 }`.

**Rules:** application `SUBMITTED`/`SHORTLISTED`; job `OPEN`/`PARTIALLY_FILLED`; no block; reserve opening (0 rows → `409 POSITION_ALREADY_FILLED`); create assignment with `terms_revision_id = current_revision_id`, `origin = APPLICATION`, `confirm_by = now + window` (Instant fallback 15 min, Project 48 h, Employment 72 h; SAD §13.8); application → `SELECTED`. If this filled the last opening, remaining open applications on the position → `EXPIRED`.

**Response `201`:** `AssignmentDetail` (§18.13), owner's view. `Location: /api/v1/assignments/{id}`.

**Errors:** `403 USER_BLOCKED`, `409 STALE_VERSION`, `409 INVALID_STATE_TRANSITION`, `409 JOB_NOT_OPEN`, `409 POSITION_ALREADY_FILLED` (example in SAD §16.7).

### 18.7 POST /positions/{position_id}/offers

Invite a specific worker (HIRE-004), including "Invite again" for repeat hiring (HIRE-015).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| D (owner of the position's job) | ✓ | `offer_create` | – | HIRE-004, HIRE-015 | `offers` (insert), `job_positions`, `jobs`, `worker_profiles`, `assignments` (repeat source), `blocks`, `background_jobs` |

```python
class OfferIn(BaseModel):
    worker_user_id: UUID
    message: str | None = Field(default=None, max_length=300)
    repeat_of_assignment_id: UUID | None = None   # a COMPLETED assignment between the same two users
```

**Rules:** position open and job `OPEN`/`PARTIALLY_FILLED` → `409 JOB_NOT_OPEN`; worker's profile `PUBLISHED` and user `ACTIVE` → `404 WORKER_NOT_FOUND`; not self → `OWN_RESOURCE`; no block → `403 USER_BLOCKED`; worker holds the trade → `422 {"worker_user_id": "NOT_ELIGIBLE"}`; no open offer for the pair (`uq_open_offer`) → `409 OFFER_ALREADY_SENT`; Instant jobs only in `FALLBACK` (dispatch handles invitations while `ACTIVE`); `expires_at = now + 72 h` for Project/Employment, `now + 10 min` for Instant fallback offers. `repeat_of_assignment_id` must be a `COMPLETED` assignment where the caller was the demand side and `worker_user_id` the worker.

The offer `message` is stored on the offer **[NEW column, §32]**.

**Response `201`:** `OfferOut` (§18.9).

### 18.8 GET /offers

Worker: offers received (default). Owner: `?sent=true` for offers the caller sent. Query: `status` (repeatable; default `SENT`), `job_id` (owner only), `limit`, `cursor`. **Response `200`:** `Page[OfferOut]`. HIRE-005.

### 18.9 GET /offers/{offer_id} **[NEW]**

```python
class OfferOut(BaseModel):
    id: UUID
    status: OfferStatus
    origin: Literal["INVITATION", "DISPATCH"]
    job: PublicJobSummary
    position: PositionSummary
    worker: WorkerCard | None            # owner's view only
    message: str | None
    match: MatchInfo | None              # dispatch offers: the score that put the worker in the top 5
    dispatch_round_no: int | None
    expires_at: datetime
    seconds_left: int                    # server-computed, for the countdown
    responded_at: datetime | None
    cancel_reason: Literal["FILLED", "OWNER_CANCELLED", "JOB_CANCELLED"] | None
    assignment_id: UUID | None           # set when ACCEPTED
    is_repeat_hire: bool
    allowed_actions: list[Literal["ACCEPT", "DECLINE", "CANCEL"]]
    created_at: datetime
```

Visible to the invitee and the job owner only.

### 18.10 POST /offers/{offer_id}/accept

Accept an invitation or an Instant dispatch offer. Acceptance **is** the worker's confirmation, so the assignment is created directly in `CONFIRMED` (SAD §13.7, §13.9).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| W (invitee), sensitive | ✓ | – | – | HIRE-005, HIRE-006, HIRE-007 | `offers`, `job_positions` (reserve), `jobs`, `dispatch_rounds`, `assignments` (insert `CONFIRMED`), `assignment_events`, `worker_availability` (Instant: available-now off), `background_jobs` |

Body: none (no `expected_version`, §3.8).

**Rules (in order, one transaction)**

1. Offer `SENT` and `expires_at > now` → `409 OFFER_NO_LONGER_VALID` (`fields.reason` = `EXPIRED`, `CANCELLED`, `DECLINED`, `ACCEPTED`).
2. Eligibility re-check: worker profile `PUBLISHED`, user `ACTIVE`, no block, job `OPEN`/`PARTIALLY_FILLED`; Instant: still available now or soon → else `409 OFFER_NO_LONGER_VALID {"reason": "NOT_ELIGIBLE"}`.
3. Reserve the opening → 0 rows: offer → `CANCELLED` (`FILLED`) and `409 POSITION_ALREADY_FILLED`.
4. Offer → `ACCEPTED`; assignment `CONFIRMED`, `origin = OFFER` or `DISPATCH`, `terms_revision_id = current`, `is_repeat_hire` set when a completed assignment between the pair exists.
5. Instant dispatch: round → `FILLED`, `jobs.dispatch_status = FILLED`, the round's other `SENT` offers → `CANCELLED` (`FILLED`), worker's `available_now_until = NULL` (SAD §13.7).

**Response `200`:** `AssignmentDetail` (worker's view). Example of the race in SAD §13.7: of two workers accepting at once, one gets `200`, the other `409 POSITION_ALREADY_FILLED`.

### 18.11 POST /offers/{offer_id}/decline and /cancel

`decline` (invitee): `SENT` → `DECLINED`; optional body `{ "reason": "BUSY" | "TOO_FAR" | "PAY_TOO_LOW" | "OTHER" }`. `cancel` (owner): `SENT` → `CANCELLED` (`OWNER_CANCELLED`); dispatch offers cannot be cancelled one by one (`409 INVALID_STATE_TRANSITION`; cancel the job instead). **Response `200`:** `OfferOut`. HIRE-005.

### 18.12 GET /assignments

The caller's assignments as worker and/or as hirer.

Query: `role` (`worker` | `demand`; default both), `status` (repeatable), `active` (bool: shorthand for `PENDING_CONFIRMATION`…`COMPLETION_PENDING`, `DISPUTED`, `NO_SHOW_REVIEW`), `limit`, `cursor`.

**Response `200`:** `Page[AssignmentListItem]` with `id`, `status`, `my_role`, `demand_type`, `job` (`id`, `title`, `locality`), `counterparty` (`user_id`, `display_name`, `rating`), `start_at`, `confirm_by`, `pay`, `allowed_actions`, `needs_my_action` (bool), `updated_at`. HIRE-008.

### 18.13 GET /assignments/{assignment_id}

Participant view (SAD §16.7).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U (participant) | – | – | – | HIRE-008, HIRE-013, HIRE-014, JOB-009 | `assignments`, `assignment_events`, `job_revisions`, `jobs`, `review_rights`, `reviews` (own), `consent_records` (counterparty `CONTACT_REVEAL`) |

```python
class AssignmentTerms(BaseModel):
    revision_id: UUID
    revision_no: int
    pay: Money
    pay_negotiable: bool
    benefits: dict[str, str]
    start_at: datetime | None
    arrive_within_min: int | None
    duration_days: int | None
    employment_type: str | None
    change_summary: str | None           # set when the terms moved to a newer revision while pending

class AssignmentEventOut(BaseModel):
    status: AssignmentStatus
    at: datetime
    actor: Literal["WORKER", "DEMAND", "ADMIN", "SYSTEM"]
    reason_code: str | None

class AssignmentDetail(BaseModel):
    id: UUID
    status: AssignmentStatus
    my_role: Literal["WORKER", "DEMAND"]
    demand_type: DemandType
    origin: Literal["APPLICATION", "OFFER", "DISPATCH"]
    job: AssignmentJobRef                 # id, title, locality, trade
    position_id: UUID
    terms: AssignmentTerms
    counterparty: CounterpartyOut         # name (full after CONFIRMED), rating, badges, contact_available
    address_line: str | None              # only CONFIRMED+ ; omitted otherwise (SAD §20.10)
    map_point: DisplayPoint | None        # exact job point, CONFIRMED+ only
    confirm_by: datetime | None
    started_at: datetime | None
    completion_initiated_by: Literal["WORKER", "DEMAND"] | None
    completion_auto_confirm_at: datetime | None
    completed_at: datetime | None
    cancel_reason: str | None
    is_late_cancellation: bool
    is_repeat_hire: bool
    review: AssignmentReviewState | None  # can_review, window_closes_at, my_review_status
    open_report_id: UUID | None           # for DISPUTED / NO_SHOW_REVIEW
    allowed_actions: list[str]            # §3.9
    timeline: list[AssignmentEventOut]
    version: int
```

`counterparty.contact_available` is `false` when the counterparty withdrew `CONTACT_REVEAL` consent; the UI then shows "This user prefers in-app coordination" (SAD §20.9).

### 18.14 POST /assignments/{assignment_id}/confirm

Worker agrees to the terms of a pending assignment. `PENDING_CONFIRMATION` → `CONFIRMED`.

```python
class ConfirmIn(BaseModel):
    expected_version: int
    terms_revision_id: UUID      # the terms the worker saw; must equal the assignment's current terms
```

**Rules:** caller is the worker; `confirm_by > now` (else `409 INVALID_STATE_TRANSITION {"reason": "CONFIRMATION_TIMEOUT"}`); `terms_revision_id` equal to the assignment's → else `409 STALE_VERSION {"reason": "TERMS_CHANGED"}` so the worker re-reads the terms; Instant: worker's available-now switched off. **Response `200`:** `AssignmentDetail`. HIRE-008, JOB-009.

### 18.15 POST /assignments/{assignment_id}/start

`CONFIRMED` → `IN_PROGRESS`, by either participant (SAD §13.9). Not allowed more than 2 hours before `start_at` (`422 {"_": "TOO_EARLY"}`) **[API-A12]**. Body `{ "expected_version": n }`. The job moves to `IN_PROGRESS` with its first started assignment. **Response `200`.** HIRE-008, HIRE-011.

### 18.16 POST /assignments/{assignment_id}/completion and /completion/confirm

`completion`: one participant marks the work finished. `IN_PROGRESS` → `COMPLETION_PENDING`; sets `completion_initiated_by/_at`; the other participant has 72 h to confirm or dispute, after which `hiring.auto_confirm_completion` completes it (`COMPLETION_AUTO_CONFIRM_HOURS`).

`completion/confirm` **[NEW, API-D08]**: the **other** participant agrees. `COMPLETION_PENDING` → `COMPLETED`. Calling it as the initiator → `409 INVALID_STATE_TRANSITION`.

On `COMPLETED`, in the same transaction: two `review_rights` rows (`window_closes_at = completed_at + 7 d`), job status recompute, outbox `assignment.completed` (work-history counts, review notifications, `reviews.publish_due` at window close).

Body (both): `{ "expected_version": n, "note": "…" (≤ 300, optional) }`. **Response `200`:** `AssignmentDetail` (with `review.can_review = true` after completion). HIRE-011, HIRE-012, REV-005, REV-006.

### 18.17 POST /assignments/{assignment_id}/completion/dispute

The other participant disagrees that the work is complete. `COMPLETION_PENDING` → `DISPUTED`; creates a `reports` row (`COMPLETION_DISPUTE`, target `ASSIGNMENT`, `subject_user_id` = initiator, `respond_by = now + 48 h`).

```python
class DisputeIn(BaseModel):
    expected_version: int
    description: str = Field(min_length=10, max_length=1000)
```

**Response `200`:** `AssignmentDetail` with `open_report_id`. Resolved by an admin (§25.7). HIRE-011.

### 18.18 POST /assignments/{assignment_id}/cancel

Either participant cancels (HIRE-009, SAD §13.11).

```python
class AssignmentCancelIn(BaseModel):
    expected_version: int
    reason: CancelReason                 # client-sendable codes only (§8.8)
    note: str | None = Field(default=None, max_length=300)   # required when reason = OTHER
```

**Rules:** allowed from `PENDING_CONFIRMATION`, `CONFIRMED`, `IN_PROGRESS`. Releases the opening if the job is still open and feasible. `is_late_cancellation = true` when cancelled < 24 h before `start_at` or while `IN_PROGRESS`. Worker cancelling a pending assignment also moves its application to `WITHDRAWN`. `SAFETY_CONCERN` notifies admins with `reports.read`. **Response `200`.**

### 18.19 POST /assignments/{assignment_id}/no-show

A participant reports that the other did not turn up (HIRE-010). `CONFIRMED` → `NO_SHOW_REVIEW`; creates a `reports` row (`NO_SHOW`, `respond_by = now + 48 h`); the opening stays held until an admin resolves it.

```python
class NoShowIn(BaseModel):
    expected_version: int
    description: str = Field(min_length=10, max_length=1000)
```

**Rules:** only after `start_at` (or, for Instant, after `confirmed_at + arrive_within_min`) → else `422 {"_": "TOO_EARLY"}`. **Response `200`:** `AssignmentDetail` with `open_report_id`.

### 18.20 GET /assignments/{assignment_id}/contact

Call and WhatsApp links for a confirmed participant (HIRE-013, SAD §18.12).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U (participant), sensitive | – | `contact_reveal` | – | HIRE-013 | `assignments`, `users` (counterparty phone), `consent_records`, `audit_logs` (`contact.reveal`, every call) |

**Rules:** status `CONFIRMED`, `IN_PROGRESS` or `COMPLETION_PENDING` → else `409 INVALID_STATE_TRANSITION`; counterparty has current `CONTACT_REVEAL` consent → else `403 CONSENT_REQUIRED {"purpose": "CONTACT_REVEAL", "party": "COUNTERPARTY"}`.

**Response `200`** (`Cache-Control: no-store`):

```json
{ "tel_uri": "tel:+919999900002",
  "whatsapp_url": "https://wa.me/919999900002?text=Hello%2C%20this%20is%20about%20Workly%20job%20%23J7K2%20(plumber%2C%20Sector%2014)",
  "label": "Opens your phone's dialer / WhatsApp. Workly cannot see these conversations." }
```

---

## 19. Review endpoints

Module `reviews`. Tables: `review_rights`, `reviews`, `review_scores`, `review_responses`, `reputation_aggregates`. Reviews are blind until both sides submit or the 7-day window closes (REV-007, A-23).

**Dimensions by direction** (SAD §14.10, A-03):

| Direction | Required dimensions (1–5 each) |
|---|---|
| `DEMAND_REVIEWS_WORKER` | `quality`, `punctuality`, `behaviour` |
| `WORKER_REVIEWS_DEMAND` | `paid_on_time`, `fair_treatment`, `workplace_safety` |

### 19.1 GET /assignments/{assignment_id}/review

The caller's review state for one assignment.

```python
class MyReviewState(BaseModel):
    can_review: bool
    direction: Literal["DEMAND_REVIEWS_WORKER", "WORKER_REVIEWS_DEMAND"] | None
    dimensions: list[str]                  # which scores the form must ask for
    window_closes_at: datetime | None
    my_review: OwnReviewOut | None         # what I submitted (visible to me even while blind)
    their_review: PublicReview | None      # only once PUBLISHED
```

**Errors:** `404 ASSIGNMENT_NOT_FOUND` (not a participant). REV-001, REV-006, REV-007.

### 19.2 PUT /assignments/{assignment_id}/review

Submit the one review (REV-001…REV-005). `PUT` because there is exactly one review per participant per assignment; a second submission is refused rather than overwriting (REV-008).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U (participant) | ✓ | `review_submit` | – | REV-001…REV-008 | `review_rights`, `reviews`, `review_scores`, `background_jobs` (`reviews.publish_due`) |

```python
class ReviewIn(BaseModel):
    overall_score: int = Field(ge=1, le=5)
    scores: dict[Literal["quality", "punctuality", "behaviour",
                         "paid_on_time", "fair_treatment", "workplace_safety"], int]
    comment: str | None = Field(default=None, max_length=500)

    @field_validator("scores")
    @classmethod
    def each_between_1_and_5(cls, v: dict[str, int]) -> dict[str, int]:
        if any(not 1 <= s <= 5 for s in v.values()):
            raise ValueError("TOO_LARGE")
        return v
```

**Rules:** a `review_rights` row exists for the caller → `404 ASSIGNMENT_NOT_FOUND`; `window_closes_at > now` → `409 REVIEW_WINDOW_CLOSED`; no existing review → `409 REVIEW_ALREADY_SUBMITTED`; `scores` keys exactly the direction's three dimensions → `422 {"scores": "DIMENSIONS_MISMATCH"}`. Stored as `SUBMITTED` (hidden). If the other side has already submitted, `reviews.publish_due` is enqueued now and both are published together.

**Response `201`:** `MyReviewState`.

### 19.3 POST /reviews/{review_id}/response

The subject of a published review replies once (REV-010).

```python
class ReviewResponseIn(BaseModel):
    body: str = Field(min_length=1, max_length=300)
```

**Rules:** caller is `subject_id`; review `PUBLISHED`; no existing response → `409 RESPONSE_ALREADY_SUBMITTED`. **Response `201`:** `{ "review_id", "body", "status": "PUBLISHED", "created_at" }`.

### 19.4 GET /users/{user_id}/reviews

Published reviews about a user in one role (REV-011).

Query: `role` (`worker` | `demand`, required), `limit`, `cursor`.

```python
class PublicReview(BaseModel):
    id: UUID
    direction: Literal["DEMAND_REVIEWS_WORKER", "WORKER_REVIEWS_DEMAND"]
    overall_score: int
    scores: dict[str, int]
    comment: str | None
    reviewer: ReviewerRef               # display_name ("Neha S." or "Deleted user"), no link to profile
    job_trade: str
    demand_type: DemandType
    published_at: datetime
    response: ReviewResponseOut | None  # PUBLISHED responses only
    allowed_actions: list[Literal["RESPOND", "REPORT"]]

class UserReviewsPage(Page[PublicReview]):
    summary: RatingSummary
```

`HIDDEN` and `REMOVED` reviews are never included (admins see them in §25.8). Blocked either way → `404 USER_NOT_FOUND`.

---
## 20. Verification endpoints

Module `verification`. Table `verification_records`. In the MVP only `PHONE` (real, from OTP) and `WORK_HISTORY` (platform-derived) can be non-mock; identity, address and skill are **mock** demo flows (`is_mock = true`, TRUST-002); background check is always `NOT_STARTED` (TRUST-005).

### 20.1 GET /me/verifications **[NEW]**

All six badges for the caller, including states hidden from others (`REJECTED`, `EXPIRED`, `REVOKED`) and `decision_reason`.

```python
class OwnVerificationOut(TrustBadge):
    id: UUID | None                 # null for kinds never started
    decision_reason: str | None
    can_start: bool                 # false for BACKGROUND and for PHONE
```

`{ "items": [OwnVerificationOut × 6] }`. TRUST-001…TRUST-007.

### 20.2 POST /verification/{kind}/start

Start a mock verification so the admin queue has something to review in the demo (TRUST-002, TRUST-004).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | ✓ | – | – | TRUST-002, TRUST-003, TRUST-004 | `verification_records` (upsert to `PENDING`), `consent_records` |

Path `kind`: `identity`, `address`, `skill`. (`phone` → `409 INVALID_STATE_TRANSITION`; `background` → `422 {"kind": "NOT_AVAILABLE"}`; `work_history` is computed from completed assignments.)

```python
class MockVerificationIn(BaseModel):
    evidence_type: Literal["MOCK_AADHAAR", "MOCK_DIGILOCKER", "MOCK_UTILITY_BILL",
                           "MOCK_ITI_CERT", "MOCK_SKILL_TEST"]
    note: str | None = Field(default=None, max_length=200)   # never real document numbers
```

**Rules:** `MOCK_VERIFICATION_DEMO` consent → `403 CONSENT_REQUIRED`; evidence type must fit the kind (`MOCK_ITI_CERT` only for `skill`, …); record must be `NOT_STARTED`, `REJECTED` or `EXPIRED` → else `409 INVALID_STATE_TRANSITION`. No file upload: the MVP never collects real identity documents (spec §13.5). **Response `202`:** `OwnVerificationOut` with `status: "PENDING"`, `is_mock: true`.

---

## 21. Safety endpoints: blocks and reports

Module `safety`. Tables: `blocks`, `reports`, `report_notes`.

### 21.1 GET /blocks **[NEW]**

Users the caller has blocked (for the settings page). `Page[{ "user_id", "display_name", "blocked_at" }]`. Users who blocked the caller are never revealed.

### 21.2 POST /blocks/{user_id} and DELETE /blocks/{user_id}

Block or unblock a user (SRCH-010, TRUST-009). Both are idempotent by nature: blocking twice or unblocking a non-blocked user returns `204`. Cannot block yourself → `422 {"user_id": "OWN_RESOURCE"}`. Blocking does not cancel existing assignments (§5.2); the response hint tells the client to offer "Report" or "Cancel assignment" if one exists:

**Response:** `204`, or `200 { "active_assignment_ids": ["…"] }` when the two users have active assignments.

### 21.3 POST /reports

Report a user, job, assignment, review, review response or media item (TRUST-009, JOB-013, REV-009).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | ✓ | `report_create` | – | TRUST-009, JOB-013, REV-009, HIRE-010 | `reports` (insert), the target's table (existence + subject), `background_jobs` (`report.opened`) |

```python
class ReportIn(BaseModel):
    target_type: Literal["USER", "JOB", "ASSIGNMENT", "REVIEW", "REVIEW_RESPONSE", "MEDIA"]
    target_id: UUID
    category: ReportCategory
    description: str = Field(min_length=10, max_length=1000)
```

**Rules:** the target must exist and be visible to the reporter (a job they saw, a review they can read, an assignment they are in) → `404 NOT_FOUND`. `subject_user_id` is resolved by the server. `NO_SHOW` and `COMPLETION_DISPUTE` must go through the assignment endpoints (§18.17, §18.19) → `422 {"category": "USE_ASSIGNMENT_ACTION"}`. A second open report by the same reporter on the same target returns the existing one with `200` instead of creating a duplicate **[API-A13]**. `UNSAFE_CONDITIONS` gets raised priority.

**Response `201`:** `OwnReportSummary`.

```python
class OwnReportSummary(BaseModel):
    """Safe status only: no moderator notes, no outcome reasons about the other party (SAD §13.6)."""
    id: UUID
    target_type: str
    target_id: UUID
    category: ReportCategory
    status: Literal["OPEN", "IN_REVIEW", "CLOSED"]     # OPEN | (ASSIGNED, AWAITING_INFO) | (RESOLVED, DISMISSED)
    outcome_public: Literal["ACTION_TAKEN", "NO_ACTION"] | None
    my_role: Literal["REPORTER", "SUBJECT"]
    respond_by: datetime | None                        # subject of NO_SHOW / COMPLETION_DISPUTE
    can_add_statement: bool
    created_at: datetime
    updated_at: datetime
```

### 21.4 GET /reports

The caller's reports (as reporter). Query `status`, `limit`, `cursor`. `Page[OwnReportSummary]`.

### 21.5 GET /reports/{report_id} **[NEW]**

`OwnReportSummary` for the reporter, or for the **subject** of a `NO_SHOW`/`COMPLETION_DISPUTE` report (they need to see that they were asked to respond, SAD §13.11). Subjects of other report categories cannot see the report → `404 REPORT_NOT_FOUND`.

### 21.6 POST /reports/{report_id}/statement **[NEW]**

The accused party's one statement on a no-show or completion dispute, within 48 h (`respond_by`, SAD §13.11, HIRE-010).

```python
class StatementIn(BaseModel):
    body: str = Field(min_length=10, max_length=1000)
```

**Rules:** caller is the report's subject; category `NO_SHOW` or `COMPLETION_DISPUTE`; `respond_by > now` → else `409 INVALID_STATE_TRANSITION`; one statement only → `409 RESPONSE_ALREADY_SUBMITTED`. Stored as a `report_notes` row authored by the subject, visible only to admins **[API-A14]**. **Response `201`:** `OwnReportSummary`.

---

## 22. Notification endpoints

Module `notifications`. Data in MongoDB `notifications` and `notification_preferences` (DB §6.1, §6.2). Notifications are written only by the `notifications.send` job; the API only reads, marks read and saves preferences. If MongoDB is down these endpoints return `503 DEPENDENCY_UNAVAILABLE {"dependency": "mongo"}` and the rest of the app keeps working (DB §15.3).

### 22.1 GET /notifications

Inbox, newest first. Query: `unread_only` (bool), `limit`, `cursor`.

```python
class NotificationOut(BaseModel):
    id: UUID
    template: str                    # 'assignment.selected' — the client renders text from it + data
    category: Literal["TRANSACTIONAL", "OPTIONAL"]
    data: dict[str, str | int | float | bool | None]   # IDs and safe display values only
    link_path: str                   # in-app route, e.g. "/worker/assignments/0193…"
    preview: str                     # server-rendered in the user's locale (§3.12)
    is_read: bool
    read_at: datetime | None
    created_at: datetime
```

**Response `200`:** `Page[NotificationOut]`. Only the caller's own documents (`recipient_id` filter, index `ix_inbox`).

**Templates** (the set `notifications.send` can produce; each needs a client translation):

| Template | Recipient | `data` keys |
|---|---|---|
| `dispatch.offer` | Worker | `offer_id`, `job_title`, `trade`, `locality`, `pay`, `expires_at` |
| `offer.received` | Worker | `offer_id`, `job_title`, `expires_at` |
| `offer.accepted` / `offer.declined` | Owner | `offer_id`, `worker_name` |
| `application.received` | Owner | `application_id`, `job_title`, `position_trade` |
| `application.shortlisted` / `application.rejected` | Worker | `application_id`, `job_title`, `rejection_code` |
| `assignment.selected` | Worker | `assignment_id`, `job_title`, `counterpart_name`, `confirm_by` |
| `assignment.confirmed` | Both | `assignment_id`, `job_title` |
| `assignment.cancelled` | Other party | `assignment_id`, `reason` |
| `assignment.confirmation_expired` | Both | `assignment_id` |
| `assignment.completion_requested` | Other party | `assignment_id`, `auto_confirm_at` |
| `assignment.completed` | Both | `assignment_id` |
| `job.terms_changed` | Applicants, invitees, participants | `job_id`, `change_summary` |
| `job.expired` / `job.filled` | Owner | `job_id` |
| `dispatch.fallback` | Owner | `job_id` |
| `review.available` / `review.reminder` | Both | `assignment_id`, `window_closes_at` |
| `review.published` | Subject | `review_id` |
| `report.update` | Reporter / subject | `report_id`, `status` |
| `report.response_requested` | Subject (no-show/dispute) | `report_id`, `respond_by` |
| `verification.status_changed` | Subject | `kind`, `status`, `is_mock` |
| `privacy.export_ready` | Requester | `request_id`, `expires_at` |
| `account.suspended` / `account.restored` | User | `reason_code` |
| `job.nearby` (OPTIONAL) | Workers | `job_id`, `trade`, `distance_label` |

### 22.2 GET /notifications/unread-count (DB §6.1)

`{ "unread": 3 }`. Polled every 30 s by the header badge; uses index `ix_unread`. No pagination.

### 22.3 POST /notifications/{notification_id}/read

Sets `is_read = true`, `read_at = now`. Already read → `204` anyway. Not the caller's → `404 NOTIFICATION_NOT_FOUND`. **Response `204`.**

### 22.4 POST /notifications/read-all

Optional body `{ "before": "2026-12-02T10:00:00Z" }` (default now) so items that arrive during the call stay unread. **Response `200`:** `{ "updated": 12 }`.

### 22.5 GET /me/notification-preferences

Missing document means defaults (DB §6.2): all categories on, no quiet hours, `version: 0`.

```python
class NotificationPreferencesOut(BaseModel):
    categories: NotificationCategories        # new_nearby_jobs, review_reminders, job_updates, product_news
    quiet_hours: QuietHours | None            # {"start": "22:00", "end": "07:00"} IST
    optional_consent: bool                    # OPTIONAL_NOTIFICATIONS consent from PostgreSQL
    version: int                              # 0 = never saved
```

### 22.6 PUT /me/notification-preferences

```python
class NotificationCategories(BaseModel):
    new_nearby_jobs: bool
    review_reminders: bool
    job_updates: bool
    product_news: bool

class QuietHours(BaseModel):
    start: str = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
    end: str = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")

class NotificationPreferencesIn(BaseModel):
    expected_version: int = Field(ge=0)       # 0 = first save (insert); otherwise optimistic update
    categories: NotificationCategories
    quiet_hours: QuietHours | None = None
```

**Rules:** `expected_version = 0` inserts (duplicate → `409 STALE_VERSION`); otherwise `update_one` filtered on `version` (DB §6.2). Transactional notifications cannot be switched off and are not listed. Turning on `new_nearby_jobs` or `product_news` without `OPTIONAL_NOTIFICATIONS` consent is saved but has no effect; the response sets `optional_consent: false` so the UI can ask for consent. **Response `200`:** `NotificationPreferencesOut`.

---

## 23. Privacy endpoints

Module `privacy`. Tables: `consent_records` (append-only), `privacy_requests`; MongoDB is read for the export.

### 23.1 GET /privacy/consents

Current state of each purpose (latest record per purpose) and whether the current notice version is granted.

```python
class ConsentStateOut(BaseModel):
    purpose: ConsentPurpose
    current_notice_version: str           # e.g. 'voice-v1' — what the app would show today
    granted: bool                         # latest record is GRANT
    granted_notice_version: str | None
    needs_reconsent: bool                 # granted an older notice version
    updated_at: datetime | None
    withdrawal_effect: str                # code: 'PROFILE_PAUSED', 'LOCALITY_ONLY', ...

class ConsentsOut(BaseModel):
    items: list[ConsentStateOut]          # all 7 purposes
    history: list[ConsentRecordOut] | None   # only with ?include_history=true
```

### 23.2 POST /privacy/consents

Grant or withdraw one purpose. Append-only: a new row each time.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – (re-granting is harmless) | – | – | PROF-004, VOICE-007, HIRE-013, spec §17 | `consent_records`, plus withdrawal effects: `worker_profiles`, `media_objects`, *(Mongo)* `voice_extractions`, `verification_records` |

```python
class ConsentIn(BaseModel):
    purpose: ConsentPurpose
    action: Literal["GRANT", "WITHDRAW"]
    notice_version: str = Field(min_length=1, max_length=40)   # the version the user actually saw
    context: str | None = Field(default=None, max_length=60)   # 'onboarding.voice_step'
```

**Rules:** `notice_version` must equal the current version for `GRANT` → `409 STALE_VERSION {"current_notice_version": "voice-v2"}` (the user saw an old notice). `WITHDRAW` of `TERMS_PRIVACY` is refused here → `422 {"purpose": "USE_DELETION_REQUEST"}` (it equals account deletion, SAD §20.9). Withdrawal effects run in the same transaction (SAD §20.9): `PROFILE_PUBLICATION` → profile `PAUSED`; `LOCATION_MATCHING` → precise points replaced by locality centroids; `VOICE_PROCESSING` → pending extractions abandoned, audio deletion enqueued; `MOCK_VERIFICATION_DEMO` → mock records deleted; `CONTACT_REVEAL` → contact action hidden. **Response `201`:** `ConsentStateOut`.

### 23.3 POST /privacy/requests

Request a data export (`ACCESS_EXPORT`), a correction (`CORRECTION`) or deletion (`DELETION`, same as §10.12).

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U, sensitive | ✓ | `export` (for `ACCESS_EXPORT`) | ✓ | AUTH-007, spec §17 | `privacy_requests`, `background_jobs` (`privacy.export` / `privacy.execute_deletion`), `audit_logs` |

```python
class PrivacyRequestIn(BaseModel):
    kind: Literal["ACCESS_EXPORT", "CORRECTION", "DELETION"]
    details: CorrectionDetails | None = None      # required for CORRECTION

class CorrectionDetails(BaseModel):
    fields: list[Literal["display_name", "phone", "reviews", "verification", "work_history", "other"]]
    explanation: str = Field(min_length=10, max_length=1000)
```

**Response `202`:** `PrivacyRequestOut`. `DELETION` follows §10.12 rules and errors. `CORRECTION` goes to the support queue (a `reports`-like admin flow is not in the MVP; admins see it in `/admin/users/{id}`) **[API-A15]**.

### 23.4 GET /privacy/requests

`Page[PrivacyRequestOut]`, newest first.

### 23.5 GET /privacy/requests/{request_id} **[NEW]**

```python
class PrivacyRequestOut(BaseModel):
    id: UUID
    kind: Literal["ACCESS_EXPORT", "CORRECTION", "DELETION"]
    status: Literal["SUBMITTED", "VERIFIED", "IN_PROGRESS", "COMPLETED", "REJECTED", "CANCELLED"]
    scheduled_for: datetime | None        # DELETION
    download_url: str | None              # ACCESS_EXPORT, COMPLETED: presigned GET, 15 min
    download_expires_at: datetime | None  # export file kept 7 days (SAD §20.12)
    rejection_reason: str | None
    created_at: datetime
    completed_at: datetime | None
```

Each `download_url` generation writes an audit row (`privacy.export_download`). The export content is defined in SAD §20.12 (notifications from MongoDB, last 90 days).

---

## 24. Analytics beacon endpoint

### 24.1 POST /analytics/events **[NEW]**

UI events from the web app (DB §6.5 "web app beacon endpoint"). Business events (job published, assignment completed) are tracked server-side and must not be sent from the client.

| Auth | Idempotency | Rate limit | Recent auth | Requirements | Reads / writes |
|---|---|---|---|---|---|
| U | – | `beacon` | – | ADM-009 | *(Mongo)* `product_events` (loss-tolerant, Pattern C) |

```python
class BeaconEvent(BaseModel):
    name: Literal["screen_viewed", "search_filter_changed", "voice_step_viewed",
                  "voice_fallback_to_form", "profile_preview_opened", "contact_button_tapped",
                  "onboarding_step_completed"]          # allow-list; anything else -> 422
    properties: dict[str, str | int | float | bool] = Field(default_factory=dict, max_length=30)
    occurred_at: datetime

class BeaconIn(BaseModel):
    events: list[BeaconEvent] = Field(min_length=1, max_length=20)
```

**Rules:** property values are scalars, strings ≤ 100 chars; property names matching `phone|address|lat|lng|name|text` are rejected (`422 {"events[0].properties.phone": "NOT_ALLOWED"}`) so the beacon cannot become a PII channel (spec §16.4). Actor stored as `actor_pseudonym`. **Response `202`**, even if MongoDB is down (events are dropped and counted in logs).

---
## 25. Admin endpoints

Module `admin` (orchestrates other modules, SAD §9.5). All routes: `sensitive=True` (§4.7), one named permission (SAD §19.12), and every write records an `audit_logs` row **in the same transaction** with `actor_id`, `actor_role`, `action`, `target_type`, `target_id`, `reason`, safe `metadata` and `correlation_id` (SAD §19.9, ADM-007, ADM-010, QAS-10).

**Common rules for admin writes**

- `reason` is required, 10–500 characters (SAD §12.16 asks for a minimum of 10) → `422 {"reason": "TOO_SHORT"}`.
- `Idempotency-Key` required.
- Responses return the updated resource in the admin projection plus `audit_id`.
- Admin list endpoints accept `limit`, `cursor` and may return `total_estimate` [API-D10].

### 25.1 GET /admin/me **[NEW]**

What the admin UI may show: `{ "user_id", "roles": ["MODERATOR"], "permissions": ["users.read", …], "environment": "demo" }`. Any admin. Lets the admin bundle hide pages without trusting the token (SAD §19.10).

### 25.2 GET /admin/users and GET /admin/users/{user_id}

Look up users (ADM-001, ADM-008).

| Query | Permission | Rule |
|---|---|---|
| `id` | `users.read` | Exact user ID |
| `phone` | `users.phone_lookup` | Exact E.164 match via `phone_hash`; **audited** (`users.phone_lookup`) and rate-limited (`admin_phone_lookup`) |
| `status` | `users.read` | Repeatable |
| `capability` | `users.read` | `WORKER` / `DEMAND` |
| `has_open_reports` | `users.read` | bool |
| `limit`, `cursor` | | |

There is no free-text name search, to stop browsing of personal data **[API-A16]**.

```python
class AdminUserSummary(BaseModel):
    """SAD §20.10 'AdminUserSummary': no phone unless the caller has users.phone_lookup and searched by it."""
    id: UUID
    display_name: str | None
    status: Literal["ACTIVE", "SUSPENDED", "DEACTIVATED", "PENDING_DELETION", "DELETED"]
    status_reason: str | None
    capabilities: list[str]
    admin_roles: list[str]
    worker_publication_state: str | None
    rating_worker: RatingSummary | None
    rating_demand: RatingSummary | None
    open_report_count: int
    is_demo: bool
    created_at: datetime

class AdminUserDetail(AdminUserSummary):
    phone_e164: str | None                # only when the caller has users.phone_lookup (audited on read)
    badges: list[OwnVerificationOut]
    recent_jobs: list[OwnerJobListItem]   # last 10
    recent_assignments: list[AssignmentListItem]   # last 10
    reports_about: list[AdminReportListItem]       # needs reports.read; omitted otherwise
    privacy_requests: list[PrivacyRequestOut]
    active_session_count: int
```

### 25.3 User suspension and session revocation

`POST /admin/users/{user_id}/suspension` (`users.suspend`, ADM-002): `ACTIVE`/`DEACTIVATED` → `SUSPENDED`; revokes all sessions (`ACCOUNT_SUSPENDED`); profile → `SUSPENDED` with `state_before_suspension`; open jobs → `SUSPENDED`; open offers/applications cancelled/withdrawn; active assignments are **not** cancelled automatically, the response lists them so the moderator decides.

```python
class SuspendIn(BaseModel):
    reason_code: Literal["FRAUD", "HARASSMENT", "SAFETY", "SPAM", "POLICY_OTHER"]
    reason: str = Field(min_length=10, max_length=500)
```

`DELETE /admin/users/{user_id}/suspension`: restore to `ACTIVE`; profile back to `state_before_suspension`; jobs stay `SUSPENDED` until restored individually. Body `{ "reason": "…" }`.

`POST /admin/users/{user_id}/sessions/revoke` (`users.revoke_sessions`): body `{ "reason": "…" }`; response `{ "revoked_count": n, "audit_id": "…" }`.

You cannot suspend yourself or a `SUPER_ADMIN` unless you are one → `403 FORBIDDEN`.

### 25.4 Assignment lookup and support contact reveal **[NEW]**

`GET /admin/assignments/{assignment_id}` (`reports.read`): full assignment with timeline, both participants (`AdminUserSummary`), terms revision, linked reports; never phone numbers (ADM-001).

`POST /admin/assignments/{assignment_id}/contact-reveal` (`contact.support_reveal`, SAD §19.12): body `{ "party": "WORKER" | "DEMAND", "reason": "…" }`; returns `{ "phone_e164": "+91…" }`; audited with the reason; rate limit `contact_reveal`. HIRE-013 ("support reveals audited").

### 25.5 Job moderation

`GET /admin/jobs` (`jobs.moderate`): filters `status`, `reported` (bool), `owner_id`, `demand_type`, `created_from`/`to`. Items: `OwnerJobListItem` + `open_report_count` + `is_demo`.

`GET /admin/jobs/{job_id}` **[NEW]**: `OwnerJobDetail` + full revision contents (`job_revisions.content`) + reports (ADM-003, SAD §12.16 "revision history").

`POST /admin/jobs/{job_id}/suspension`: any status except `DRAFT` → `SUSPENDED`, saves `status_before_suspension`; open offers cancelled; applicants notified with a neutral message; body `SuspendIn`. `DELETE …/suspension`: restore. ADM-003, JOB-013.

`POST /admin/job-media/{media_id}/moderation` **[NEW]**: body `{ "action": "HIDE" | "RESTORE" | "REMOVE", "reason": "…" }` on `job_media.moderation_state`. ADM-004.

### 25.6 Verification queue (mock)

`GET /admin/verification-records` (`verification.review`, ADM-005): filters `status` (default `PENDING`), `kind`; sorted oldest first. Every item has `is_mock` and the UI labels it "DEMO" (SAD §12.16).

`POST /admin/verification-records/{record_id}/decision`:

```python
class VerificationDecisionIn(BaseModel):
    expected_version: int
    decision: Literal["VERIFIED", "REJECTED", "REVOKED"]
    reason: str = Field(min_length=10, max_length=500)
    expires_in_days: int | None = Field(default=None, ge=30, le=1095)   # VERIFIED only
```

Transitions: `PENDING` → `VERIFIED`/`REJECTED`; `VERIFIED` → `REVOKED`. Sets `reviewer_id`, `decided_at`, `decision_reason`; enqueues `verification.mock_status_changed`. TRUST-006, TRUST-007. **Errors:** `409 INVALID_STATE_TRANSITION`, `409 STALE_VERSION`.

### 25.7 Report queue

`GET /admin/reports` (`reports.read`, ADM-006): filters `status` (default `OPEN`, `ASSIGNED`, `AWAITING_INFO`), `category`, `assigned_to` (`me` allowed), `target_type`, `older_than_hours`. Sorted `priority DESC, created_at ASC`.

`GET /admin/reports/{report_id}`: `RestrictedReportDetail` = report + target snapshot (job revision, review text, assignment timeline) + reporter and subject `AdminUserSummary` + all `report_notes` (including the subject's statement) + prior reports about the subject (count by outcome).

`POST /admin/reports/{report_id}/assignment` (`reports.resolve`): body `{ "assignee_id": "…" | null, "reason"?: … }` (null = assign to self). `OPEN`/`AWAITING_INFO` → `ASSIGNED`.

`POST /admin/reports/{report_id}/notes`: body `{ "body": 1–2000 chars }`. Internal only (SAD §13.6). **Response `201`.**

`POST /admin/reports/{report_id}/awaiting-info` **[NEW]**: `ASSIGNED` → `AWAITING_INFO`, body `{ "reason": "…", "ask_party": "REPORTER" | "SUBJECT" | null }`; notifies the named party with a neutral template.

`POST /admin/reports/{report_id}/resolution`:

```python
class ReportResolutionIn(BaseModel):
    expected_version: int
    status: Literal["RESOLVED", "DISMISSED"]
    outcome: Literal["NO_ACTION", "CONTENT_REMOVED", "WARNING", "JOB_SUSPENDED",
                     "ACCOUNT_SUSPENDED", "VERIFICATION_REVOKED", "UNRESOLVED"]
    reason: str = Field(min_length=10, max_length=500)
    assignment_outcome: Literal["COMPLETED", "CANCELLED"] | None = None   # required for DISPUTED / NO_SHOW_REVIEW
    uphold_no_show: bool | None = None                                     # NO_SHOW only
```

**Rules:** for `DISPUTED`/`NO_SHOW_REVIEW` assignments `assignment_outcome` is required and moves the assignment (`ADMIN_RESOLUTION`); `uphold_no_show = true` records the upheld no-show on the report, releases the opening and enqueues `reputation.refresh`, which recomputes `reliability_flags` from upheld reports (the aggregate stays rebuildable, SAD §13.11, §14.2). Outcomes that act on other resources (`CONTENT_REMOVED`, `JOB_SUSPENDED`, `ACCOUNT_SUSPENDED`, `VERIFICATION_REVOKED`) run the same use cases as §25.3–§25.8 in the same transaction. Reporter and subject receive `report.update` with the public outcome only. HIRE-010, HIRE-011, ADM-006, ADM-007.

### 25.8 Content moderation

`GET /admin/reviews` (`reviews.moderate`): filters `status`, `reported` (bool), `subject_id`. Includes `HIDDEN`/`REMOVED` reviews and their responses.

`POST /admin/reviews/{review_id}/moderation`:

```python
class ModerationIn(BaseModel):
    action: Literal["HIDE", "RESTORE", "REMOVE"]
    reason: str = Field(min_length=10, max_length=500)
    expected_version: int | None = None     # required for reviews (they have version)
```

Review transitions: `PUBLISHED` → `HIDDEN` (`HIDE`); `HIDDEN` → `PUBLISHED` (`RESTORE`) or `REMOVED`; `PUBLISHED` → `REMOVED`. Every change enqueues `reputation.refresh` (REV-012). ADM-004, QAS-10.

`POST /admin/review-responses/{review_id}/moderation` **[NEW]**, `POST /admin/portfolio/{item_id}/moderation` (`portfolio.moderate`), `POST /admin/work-history/{entry_id}/moderation` **[NEW]** (`portfolio.moderate`): same body, acting on `moderation_state` / `status` (`VISIBLE`/`PUBLISHED` ↔ `HIDDEN` → `REMOVED`). ADM-004.

### 25.9 Metrics

`GET /admin/metrics/overview` (`analytics.read`, ADM-009): query `from`, `to` (dates, max 92 days), `include_demo` (bool, default false). Reads `daily_metrics` (MongoDB) plus live counts from PostgreSQL for today.

```python
class MetricsOverviewOut(BaseModel):
    period: DateRange
    data_as_of: datetime                     # freshness shown on each card (SAD §12.16)
    kpis: dict[str, float | None]            # the 12 metrics of DB §6.6
    series: dict[str, list[DailyPoint]]      # per-day values for charts
    live: LiveCounts                         # open jobs, workers available now, assignments in progress
```

Users with the "operational subset" of `analytics.read` (MODERATOR, TECH_ADMIN) receive only operational KPIs (`median_report_resolution_s`, `api_success_rate`, `position_fill_rate`) **[API-A17]**.

`GET /admin/metrics/funnel`: query `funnel` (`WORKER_ACTIVATION`, `JOB_TO_HIRE`, `INSTANT_DISPATCH`), `from`, `to`; returns step counts from `product_events`.

`GET /admin/metrics/export.csv` (`analytics.export`, ADM-011): same filters as overview; `Content-Type: text/csv`; aggregates only, never row-level personal data; audited; rate limit `export`.

### 25.10 GET /admin/audit-logs

`audit.read`, ADM-010. Filters: `actor_id`, `action` (prefix match, e.g. `review.`), `target_type`, `target_id`, `from`, `to`, `limit`, `cursor`. Read-only; there is no endpoint that changes or deletes audit rows.

### 25.11 System

`GET /admin/system/overview` (`system.read`): request rate, error rate and latency buckets from `api_request_stats` (last 60 min), queue depth and oldest pending age per queue, `DEAD` count, worker heartbeats, provider status (SAD §24.11).

`GET /admin/system/jobs`: filters `status` (default `DEAD`), `job_type`, `queue`; items show `id`, `job_type`, `attempts`, `last_error_code`, `correlation_id`, timestamps. Payloads are shown (they carry IDs only, SAD §17.7).

`POST /admin/system/jobs/{job_id}/replay` (`system.replay_jobs`): `DEAD` → `PENDING`, `attempts = 0`, `run_at = now`; body `{ "reason": "…" }`; audited. `409 INVALID_STATE_TRANSITION` for any other status.

### 25.12 Match configurations

`GET /admin/match-configs` (`match_config.manage`): all versions, active one flagged.

`POST /admin/match-configs`: create a new **inactive** version.

```python
class MatchConfigIn(BaseModel):
    version: str = Field(pattern=r"^mc-[0-9]{4}-[0-9]{2}-v[0-9]+$")
    config: MatchConfigBody          # SAD §15.13 shape, strictly validated
    notes: str = Field(min_length=10, max_length=1000)

    @model_validator(mode="after")
    def weights_sum_to_one(self) -> "MatchConfigIn":
        if abs(sum(self.config.weights.model_dump().values()) - 1.0) > 1e-6:
            raise ValueError("WEIGHTS_MUST_SUM_TO_1")
        return self
```

`POST /admin/match-configs/{version}/activate`: body `{ "reason": "…" }`; one transaction flips `is_active` (unique partial index guarantees one active); audited; new searches use it immediately, cursors issued with the old version keep working until they expire (SAD §15.14). `409 MATCH_CONFIG_ACTIVE` if already active.

### 25.13 Admin roles

`GET /admin/roles` (`roles.manage`): active grants (and revoked with `?include_revoked=true`).

`POST /admin/roles` (recent auth ✓, ADM-012): body `{ "user_id", "role", "reason" (5–300) }`. Target must be an `ACTIVE` user; duplicate active grant → `409 INVALID_STATE_TRANSITION`. The target's next token refresh gets `adm = true`.

`DELETE /admin/roles/{grant_id}` (recent auth ✓): body `{ "reason": "…" }` (stored as `revoke_reason`). Revoking the last active `SUPER_ADMIN` → `409 LAST_SUPER_ADMIN`. The target's admin sessions are not revoked, but every admin request re-reads permissions, so access ends immediately.

### 25.14 POST /admin/demo/reset

`demo.reset`, non-production only. In production the route is **not mounted**, so it returns `404 NOT_FOUND`. Body `{ "reason": "…", "seed": "demo" }`. Runs the reset procedure (SAD §22.11) as a background job and returns `202 { "background_job_id": "…" }`. Audited.

---

## 26. Health endpoints

### 26.1 GET /health/live and GET /health/ready

Public, no auth, no rate limit, excluded from `api_request_stats`.

| Endpoint | Checks | `200` body | Failure |
|---|---|---|---|
| `/health/live` | Process responds | `{ "status": "ok" }` | (no response) |
| `/health/ready` | `SELECT 1` within 1 s; Alembic head matches the build; MongoDB `ping` within 500 ms | `{ "status": "ok" \| "degraded", "checks": { "postgres": "ok", "migrations": "ok", "mongo": "ok" \| "down" } }` | `503` only when PostgreSQL or migrations fail. MongoDB down → `200` with `"degraded"`, because core business still works (DB §15.3) |

### 26.2 GET /health/dependencies

`system.read`. `{ "storage": "ok", "otp": "mock", "voice_model": "loaded", "mongo": "ok", "queues": { "default": { "depth": 3, "oldest_s": 4 }, "voice": { "depth": 0, "oldest_s": null } }, "workers": [ { "id": "worker-1", "last_seen": "…" } ] }`.

---

## 27. Asynchronous results the client polls for

The MVP has no WebSockets or server push (DB O-3). These are the long-running things and how the client learns the result:

| Operation | Start | Poll | Interval / stop | Final states |
|---|---|---|---|---|
| OTP delivery | `POST /auth/otp/request` | – | – | User types the code |
| Image processing | `POST /media/{id}/finalize` | `GET /media/{id}` | 1 s, stop at 30 s | `READY`, `REJECTED` |
| Voice extraction | `POST /worker/voice-extractions` | `GET /worker/voice-extractions/{id}` | 2 s, stop at 90 s (SAD §12.15) | `SUCCEEDED`, `FAILED`, `ABANDONED` |
| Instant dispatch | `POST /jobs/{id}/publish` | `GET /jobs/{id}/dispatch` | 5 s while `ACTIVE` | `FILLED`, `FALLBACK`, `CANCELLED` |
| Pending assignment | select / offer | `GET /assignments/{id}` | 15 s while `PENDING_CONFIRMATION` (SAD §12.11) | any other status |
| Notifications badge | – | `GET /notifications/unread-count` | 30 s while the tab is visible | – |
| Privacy export | `POST /privacy/requests` | `GET /privacy/requests/{id}` | Not polled; `privacy.export_ready` notification | `COMPLETED`, `REJECTED` |

Polling requests are cheap reads by primary key or a covered index; they are not rate-limited, but the client must stop polling when the tab is hidden (`document.visibilityState`).

---

## 28. Versioning, OpenAPI and client generation

### 28.1 URL versioning

- The major version is in the path: `/api/v1`. There is no header-based versioning.
- **Allowed within v1** (SAD §16.5): adding optional request fields, adding response fields, adding endpoints, adding enum values to response fields (clients handle unknown values, §3.3), adding error codes (clients fall back on the HTTP status), loosening a validation limit.
- **Needs v2** (or a new endpoint): removing or renaming a field, changing a field's type or meaning, making an optional request field required, tightening a limit, changing a status code, changing pagination shape.
- When v2 exists, v1 is kept for at least one release cycle with `Deprecation: true` and `Sunset: <date>` headers on every v1 response, plus a `Link: <…/api/v2/…>; rel="successor-version"` where one exists. In the MVP the web app is the only client and ships with the API, so v2 is not expected before the pilot ends.

### 28.2 OpenAPI as the contract (SAD §16.9)

- FastAPI generates `/api/v1/openapi.json`; Swagger UI at `/api/v1/docs` in local, CI and staging only.
- CI exports the schema to `docs/api/openapi.json` and fails if it differs from the committed copy, so every contract change is reviewed in the pull request.
- The frontend runs `openapi-typescript docs/api/openapi.json -o apps/web/lib/api/schema.d.ts`; a breaking change fails the frontend type check.
- A Postman collection is generated from the same file (Report Table 2.2).
- Every route declares `summary`, `description` (with requirement IDs), `tags=[module]`, `response_model`, and `responses={…}` for each documented error so Swagger lists them (SAD §11.13). Request models carry `json_schema_extra={"examples": [...]}` taken from this document.
- Event and job payload schemas (SAD §17.6) follow the same compatibility rules, versioned by `payload_version`.

### 28.3 Contract change process

1. Update this document (or open a PR that changes it) for any endpoint change.
2. Change the Pydantic models and routes.
3. Regenerate `docs/api/openapi.json` and `schema.d.ts`.
4. The PR title includes the requirement ID (SAD §4.5).

---

## 29. FastAPI implementation guide

### 29.1 Router layout

One router per module, mounted under `/api/v1` in `app/main.py`. Routers only translate HTTP to use-case calls; all rules live in `service.py`/`domain.py` (SAD §11.1).

```text
apps/api/app/
  main.py                      # create_app(): middleware, exception handlers, include_router(...)
  core/
    errors.py                  # AppError hierarchy (SAD §11.15) + handlers (§6.5)
    idempotency.py             # idempotent("operation") dependency (§3.7)
    ratelimit.py               # rate_limit("name") dependency (§7)
    pagination.py              # Page[T], cursor encode/decode/sign (§3.5)
    schemas.py                 # Money, LocalityRef, Distance, TrustBadge, ... (§8)
  modules/
    identity/router.py         # /auth/*, /me, /me/capabilities, /me/sessions, /me/deactivation
    privacy/router.py          # /me/deletion-requests, /privacy/*
    catalog/router.py          # /catalog/*
    media/router.py            # /media/*
    workers/router.py          # /worker/profile, /worker/availability, /worker/portfolio, /worker/work-history
    voice/router.py            # /worker/voice-extractions/*
    demand/router.py           # /demand/profile
    jobs/router.py             # /jobs/*
    matching/router.py         # /workers/search, /workers/{id}, /matching/*
    hiring/router.py           # /positions/*, /applications/*, /offers/*, /assignments/* (except review)
    reviews/router.py          # /assignments/{id}/review, /reviews/*, /users/{id}/reviews
    verification/router.py     # /me/verifications, /verification/*
    safety/router.py           # /blocks/*, /reports/*
    notifications/router.py    # /notifications/*, /me/notification-preferences
    analytics/router.py        # /analytics/events
    admin/router.py            # /admin/* (sub-routers per area)
    health/router.py           # /health/*
```

### 29.2 A fully documented route

The example the team should copy. Comments explain *why*, per SAD §11.13.

```python
# apps/api/app/modules/hiring/router.py
"""HTTP routes for the hiring module (applications, offers, assignments).

Routes are thin: they declare auth, idempotency and rate limits, call one use case,
and return a response projection. Business rules live in hiring/service.py.
"""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.core.idempotency import idempotent
from app.core.ratelimit import rate_limit
from app.core.schemas import ErrorResponse
from app.modules.identity.deps import Principal, require_capability
from app.modules.identity.domain import Capability

from . import service
from .schemas import ApplicationIn, ApplicationOut

router = APIRouter(tags=["hiring"])


@router.post(
    "/positions/{position_id}/applications",
    status_code=status.HTTP_201_CREATED,
    response_model=ApplicationOut,
    summary="Apply to a position",
    description=(
        "Worker applies to one position of a published job. Implements HIRE-001.\n\n"
        "Requires `Idempotency-Key`. The match score at apply time is stored on the "
        "application so the owner's candidate list does not depend on telemetry."
    ),
    responses={
        404: {"model": ErrorResponse, "description": "POSITION_NOT_FOUND"},
        403: {"model": ErrorResponse, "description": "USER_BLOCKED"},
        409: {"model": ErrorResponse,
              "description": "ALREADY_APPLIED, JOB_NOT_OPEN, POSITION_ALREADY_FILLED"},
        422: {"model": ErrorResponse, "description": "PROFILE_INCOMPLETE, VALIDATION_FAILED"},
        429: {"model": ErrorResponse, "description": "RATE_LIMITED (application_create)"},
    },
)
async def apply_to_position(
    position_id: UUID,
    body: ApplicationIn,
    # Order matters (SAD §11.12): rate limit -> auth -> capability -> idempotency.
    _rl: Annotated[None, Depends(rate_limit("application_create"))],
    principal: Annotated[Principal, Depends(require_capability(Capability.WORKER))],
    idem: Annotated[service.IdempotencyContext, Depends(idempotent("applications.create"))],
    uow: service.UoWDep,
) -> ApplicationOut:
    # The use case owns the transaction and the idempotency record, so the record
    # and the new application commit together (DB D-10).
    return await service.apply_to_position(uow, principal, position_id, body, idem)
```

### 29.3 Request model conventions

```python
class StrictModel(BaseModel):
    """Base for every request body (API-D13): unknown fields are errors, strings are trimmed."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, frozen=True)

class ResponseModel(BaseModel):
    """Base for every response projection: built from ORM rows or dicts; only declared
    fields are serialised, which is the leak protection of ADR-007."""
    model_config = ConfigDict(from_attributes=True)
```

- Money is always `Money`, never a bare integer in a response.
- Datetimes are timezone-aware; a naive datetime in a request → `422 {"field": "INVALID_FORMAT"}`.
- Each request model has one example in `json_schema_extra`, copied from this document.

### 29.4 Middleware order

As SAD §11.12: body-size limit → correlation ID → security headers → request logging and stats → exception mapping → (route dependencies) rate limit → authentication → coarse authorization → schema validation → idempotency → use case → response projection.

---

## 30. Testing the API contract

| Test | What it proves | Where | Requirement / QAS |
|---|---|---|---|
| OpenAPI drift check | Committed `openapi.json` equals the generated one | CI | SAD §16.9 |
| Authorization matrix | Every `{id}` route × a foreign user returns `404`, never data | `tests/api/test_authz_matrix.py` (parametrised from the route table) | QAS-04 |
| Projection snapshots | `PublicWorkerProfile`, `PublicJobSummary`, `WorkerCard`, `NotificationOut` contain no `phone`, `lat`, `lng`, `address_line`, `base_point` keys | `tests/api/test_projections.py` | QAS-05, API-D14 |
| Final-opening race | 20 parallel selects / accepts on a 1-opening position → exactly one `2xx`, nineteen `409 POSITION_ALREADY_FILLED` | `tests/concurrency/test_final_opening.py` | QAS-02, HIRE-007 |
| Idempotency | Same key + same body replays (header `Idempotent-Replayed`); same key + other body → `409 IDEMPOTENCY_KEY_REUSED`; parallel same key → one runs, other `409 IDEMPOTENCY_IN_PROGRESS` | `tests/api/test_idempotency.py` | SAD §14.5 |
| Error envelope | Every `4xx/5xx` from every route matches `ErrorResponse`; `500` hides the stack trace | `tests/api/test_errors.py` | §6 |
| Rate limits | Limits from §7 hit exactly at N+1; `Retry-After` set | `tests/api/test_ratelimits.py` | SAD §19.11 |
| Refresh rotation | Reuse after grace → `401 SESSION_REVOKED`; 10 s concurrency grace works | `tests/api/test_refresh.py` | AUTH-003 |
| Ranking regression | Report Table 5.1 order and scores ±0.1 | `matching/tests/test_report_table_5_1.py` | SAD §15.10 |
| Audit on admin writes | Each admin write route leaves exactly one `audit_logs` row with reason | `tests/api/test_admin_audit.py` | QAS-10, ADM-010 |
| Mongo down | Notifications/voice return `503 {"dependency":"mongo"}`; hiring, jobs, search still `2xx`; `/health/ready` is `degraded` | `tests/api/test_mongo_degraded.py` | DB §15.3, QAS-06 |
| Frontend contract | MSW mocks built from this document's examples; Playwright journeys | `apps/web/tests` | SAD §25.9 |

---
## 31. Traceability: endpoints to requirements and storage

Three checks, so nothing is missed in either direction:

- **31.1** every Spec §7 requirement (all 109 IDs, the same list DB §18.2 covers) → the endpoints that implement it;
- **31.2** every endpoint (the 150 rows of §9) → requirements and the tables/collections it touches;
- **31.3** every PostgreSQL table and MongoDB collection (DB §3.2) → the endpoints that read or write it, so no stored data is unreachable or unaccounted for.

Endpoint numbers (`#n`) refer to the §9 catalogue.

### 31.1 Requirements → endpoints

✅ = implemented by the listed endpoints. ✅ *(job)* = the endpoint starts it and a background job (SAD §17.7) completes it.

**Authentication and account (AUTH)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| AUTH-001 | Phone OTP sign-in and registration | #1, #2 | ✅ |
| AUTH-002 | OTP expiry, attempts, rate limits | #1, #2 (§7 limiters) | ✅ |
| AUTH-003 | Secure session with refresh | #2, #3 | ✅ |
| AUTH-004 | Sign out, manage sessions | #4, #8, #9, #10 | ✅ |
| AUTH-005 | Choose worker and/or hirer role | #5, #7 | ✅ |
| AUTH-006 | Name and language settings | #5, #6 | ✅ |
| AUTH-007 | Account deletion with grace period | #13, #14, #104 | ✅ *(job)* |
| AUTH-008 | Deactivate account | #11, #12 | ✅ |
| AUTH-009 | Safe test/demo OTP mode | #1 (`dev_code` only when `OTP_MOCK_ECHO`; mock refused in production) | ✅ |

**Worker onboarding and profile (PROF)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| PROF-001 | Core worker profile fields | #24, #25, #26 | ✅ |
| PROF-002 | Secondary trades with own experience and wages | #25, #26 | ✅ |
| PROF-003 | Completeness indicator, publish checklist | #24 (`completeness`), #27 (`PROFILE_INCOMPLETE`) | ✅ |
| PROF-004 | Publish only with required data and consent | #27, #103 | ✅ |
| PROF-005 | Public profile and preview | #30, #60 | ✅ |
| PROF-006 | Edit and pause profile | #26, #28, #29 | ✅ |
| PROF-007 | Prior work (with and without photos) | #36, #39, #40, #41, #42 | ✅ |
| PROF-008 | Portfolio photos with captions and order | #21, #22, #35, #36, #37, #38 | ✅ |
| PROF-009 | Upload safety (type, size, EXIF strip) | #21, #22, #23 | ✅ *(job)* |
| PROF-010 | Self-declared vs platform-verified labels | #35, #36, #39, #60 (`source`, `is_self_declared`) | ✅ |
| PROF-011 | Availability: now, weekly, date ranges | #31, #32, #33, #34 | ✅ |
| PROF-012 | Available-now expires automatically | #32 | ✅ *(job)* |
| PROF-013 | Work preferences | #25, #26 | ✅ |
| PROF-014 | Approximate public location | #25 (`LocationInput`), #59, #60 (`display_point`, `distance`) | ✅ |

**Voice onboarding (VOICE)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| VOICE-001 | Record and upload voice (≤ 90 s) | #21 (`VOICE_AUDIO`), #22, #43 | ✅ |
| VOICE-002 | Processing status | #44 | ✅ |
| VOICE-003 | Review before saving | #44, #45 | ✅ |
| VOICE-004 | Nothing published automatically | #45 (saves draft only) | ✅ |
| VOICE-005 | Missing / low-confidence fields | #44 (`missing_fields`, `value: null`) | ✅ |
| VOICE-006 | Manual path always available | #25 | ✅ |
| VOICE-007 | Consent before processing, processor named | #103, #43, #44 (`processor`) | ✅ |
| VOICE-008 | Audio deleted after use | #46; #43 schedules `voice.delete_audio` | ✅ *(job)* |
| VOICE-009 | Failure never damages the profile | #44 (`FAILED`, `503` fallback), #25 | ✅ |
| VOICE-010 | Model and extractor recorded | #43 (stored in `voice_extractions`; not exposed to the client) | ✅ |

**Jobs (JOB)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| JOB-001 | Create drafts for three demand types | #50 | ✅ |
| JOB-002 | Full validation at publish | #53, #61 | ✅ |
| JOB-003 | Instant job rules | #50, #53 | ✅ |
| JOB-004 | Project job rules, multiple positions | #50, #53 | ✅ |
| JOB-005 | Employment job rules | #50, #53 | ✅ |
| JOB-006 | Positions with own trade, openings, pay | #50, #52 | ✅ |
| JOB-007 | Close, repost, preview | #51, #54, #56 | ✅ |
| JOB-008 | Material changes create revisions and notify | #52 | ✅ |
| JOB-009 | Accepted terms are preserved | #52, #77, #78 (`terms_revision_id`) | ✅ |
| JOB-010 | Jobs expire | #53 (`expires_at`) | ✅ *(job)* |
| JOB-011 | Only open jobs are discoverable | #49, #59 | ✅ |
| JOB-012 | Job photos | #21, #50, #52 (`media_ids`) | ✅ |
| JOB-013 | Report and suspend fake jobs | #94, #118, #119 | ✅ |
| JOB-014 | Posting limits, duplicate warning | #50 (`warnings`), #53 (`job_create`) | ✅ |

**Discovery and matching (SRCH)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| SRCH-001 | Hirer searches workers | #59 | ✅ |
| SRCH-002 | Worker browses jobs | #49 | ✅ |
| SRCH-003 | Hard eligibility filters | #49, #59, #61 | ✅ |
| SRCH-004 | Worker search filters | #59 | ✅ |
| SRCH-005 | Job feed filters | #49 | ✅ |
| SRCH-006 | Locality search (English and Hindi) | #20 | ✅ |
| SRCH-007 | Explained ranking | #49, #59, #62 (`MatchInfo`) | ✅ |
| SRCH-008 | Fresh availability | #32, #59 | ✅ |
| SRCH-009 | New workers not penalised (prior) | #59, #62 | ✅ |
| SRCH-010 | Exclude blocked / suspended / unpublished | #49, #59, #60, #92 | ✅ |
| SRCH-011 | Ranking order is server-defined | #49, #59 (no `sort` parameter) | ✅ |
| SRCH-012 | Stable pagination | #49, #59 (ranked cursor) | ✅ |

**Hiring (HIRE)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| HIRE-001 | Apply to a position | #63 | ✅ |
| HIRE-002 | See and withdraw applications | #64, #65, #66 | ✅ |
| HIRE-003 | Shortlist, reject, select | #58, #67, #68, #69 | ✅ |
| HIRE-004 | Invite a worker | #70 (and dispatch offers from #53) | ✅ |
| HIRE-005 | Accept, decline, expiry of offers | #71, #72, #73, #74, #75 | ✅ |
| HIRE-006 | Assignment only from selection/acceptance | #69, #73 | ✅ |
| HIRE-007 | No overfilling under concurrency | #69, #73 | ✅ |
| HIRE-008 | Assignment status and confirmation | #76, #77, #78, #79 | ✅ |
| HIRE-009 | Cancellation with reasons | #83 | ✅ |
| HIRE-010 | No-show handling | #84, #96, #97, #128 | ✅ |
| HIRE-011 | Completion, confirmation, dispute | #80, #81, #82, #128 | ✅ |
| HIRE-012 | Completion unlocks reviews and history | #81 | ✅ *(job)* |
| HIRE-013 | Contact only for confirmed participants | #85, #115 | ✅ |
| HIRE-014 | Assignment history | #77 (`timeline`) | ✅ |
| HIRE-015 | Repeat hiring | #70 (`repeat_of_assignment_id`) | ✅ |

**Reviews and reputation (REV)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| REV-001 | One review per participant per assignment | #86, #87 | ✅ |
| REV-002 | Hirer rates worker (quality, punctuality, behaviour) | #87 | ✅ |
| REV-003 | Worker rates hirer (paid on time, fair treatment, safety) | #87 | ✅ |
| REV-004 | Score range and comment limits | #87 | ✅ |
| REV-005 | Reviews per assignment (multi-worker projects) | #87 | ✅ |
| REV-006 | 7-day window | #86, #87 | ✅ |
| REV-007 | Blind until both submit or window closes | #86, #87 | ✅ *(job)* |
| REV-008 | No editing after submission | #87 (second submit → `409`) | ✅ |
| REV-009 | Report a review | #94 | ✅ |
| REV-010 | One public response | #88 | ✅ |
| REV-011 | Show count with average | #60, #89 (`RatingSummary`) | ✅ |
| REV-012 | Confidence-adjusted reputation for ranking | #59, #62, #130 | ✅ *(job)* |
| REV-013 | Reliability separate from ratings | #83 (`is_late_cancellation`), #128 (`uphold_no_show`) | ✅ |

**Trust and safety (TRUST)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| TRUST-001 | Phone verification as its own badge | #2, #17 | ✅ |
| TRUST-002 | Other verifications are mock in MVP | #90, #122 | ✅ |
| TRUST-003 | Mock status visible everywhere | #17, #59, #60 (`is_mock`) | ✅ |
| TRUST-004 | Verification states and evidence types | #17, #90 | ✅ |
| TRUST-005 | No background check | #90 (`background` refused) | ✅ |
| TRUST-006 | Reviewer and reason recorded | #122 | ✅ |
| TRUST-007 | Expiry and revocation | #122 | ✅ |
| TRUST-008 | Hirer trust signals for workers | #47, #49, #51 (`PublicDemandSummary`) | ✅ |
| TRUST-009 | Report and block | #91, #92, #93, #94 | ✅ |
| TRUST-010 | Badges never used as hard filters | #59 | ✅ |

**Administration (ADM)**

| ID | Requirement (short) | Endpoints | ✓ |
|---|---|---|:-:|
| ADM-001 | Look up users, jobs, assignments | #109, #110, #114, #116, #117 | ✅ |
| ADM-002 | Suspend / restore users | #111, #112, #113 | ✅ |
| ADM-003 | Moderate jobs | #116, #117, #118, #119 | ✅ |
| ADM-004 | Moderate reviews, responses, portfolio, work history, job photos | #120, #129–#133 | ✅ |
| ADM-005 | Verification queue | #121, #122 | ✅ |
| ADM-006 | Report queue and resolution | #123–#128 | ✅ |
| ADM-007 | Reasons required on sensitive actions | every admin write (§25 common rules) | ✅ |
| ADM-008 | Restricted personal data for admins | #109, #110, #115 | ✅ |
| ADM-009 | Operational dashboards | #107, #134, #135, #138 | ✅ |
| ADM-010 | Immutable audit log | #137 (read-only) + audit row on every admin write | ✅ |
| ADM-011 | Export aggregates | #136 | ✅ |
| ADM-012 | Admin role management | #144, #145, #146 | ✅ |

**Total: 109 of 109 requirements mapped to at least one endpoint.**

**Features without a Spec §7 ID** (from SAD/Spec sections):

| Feature | Source | Endpoints |
|---|---|---|
| Consent management | Spec §17, SAD §20.9 | #102, #103 |
| Privacy export / correction | SAD §20.7, §20.12 | #104, #105, #106 |
| In-app notifications and preferences | SAD §9.5, DB §6.1–§6.2 | #15, #16, #98–#101 |
| Catalogue | SAD §11 | #18, #19, #20 |
| Instant dispatch radar | SAD §13.7, §12.10 | #53, #57 |
| Match preview and configuration | SAD §15.6, §15.13 | #61, #141, #142, #143 |
| Demand profile | DB §5.6 | #47, #48 |
| System operations | SAD §22.9, §24.11 | #138–#140, #148–#150 |
| Demo reset | SAD §22.11 | #147 |

### 31.2 Endpoints → requirements and storage

PostgreSQL tables in plain text; MongoDB collections in *italics*. "R" = read only.

| # | Endpoint | Requirements | PostgreSQL | MongoDB |
|---:|---|---|---|---|
| 1 | `POST /auth/otp/request` | AUTH-001, 002, 009 | `otp_challenges`, `rate_limit_counters`, `users` (R) | – |
| 2 | `POST /auth/otp/verify` | AUTH-001, 002, 003, TRUST-001 | `otp_challenges`, `users`, `verification_records`, `auth_sessions`, `audit_logs` | – |
| 3 | `POST /auth/refresh` | AUTH-003 | `auth_sessions`, `users` (R), `audit_logs` | – |
| 4 | `POST /auth/sign-out` | AUTH-004 | `auth_sessions` | – |
| 5 | `GET /me` | AUTH-005, 006 | `users`, `user_capabilities`, `admin_role_grants`, `consent_records`, `privacy_requests` (R) | – |
| 6 | `PATCH /me` | AUTH-006 | `users` | – |
| 7 | `POST /me/capabilities/{capability}` | AUTH-005 | `user_capabilities`, `demand_profiles`, `idempotency_records` | – |
| 8 | `GET /me/sessions` | AUTH-004 | `auth_sessions` (R) | – |
| 9 | `DELETE /me/sessions/{id}` | AUTH-004 | `auth_sessions` | – |
| 10 | `POST /me/sessions/revoke-all` | AUTH-004 | `auth_sessions`, `audit_logs`, `idempotency_records` | – |
| 11–12 | `POST/DELETE /me/deactivation` | AUTH-008 | `users`, `worker_profiles`, `jobs`, `job_positions`, `applications`, `offers`, `assignments` (R) | – |
| 13 | `POST /me/deletion-requests` | AUTH-007 | `privacy_requests`, `users`, `worker_profiles`, `jobs`, `assignments` (R), `background_jobs`, `audit_logs` | – |
| 14 | `POST /me/deletion-requests/{id}/cancel` | AUTH-007 | `privacy_requests`, `users`, `background_jobs` | – |
| 15–16 | `GET/PUT /me/notification-preferences` | (SAD §9.5) | `consent_records` (R) | *`notification_preferences`* |
| 17 | `GET /me/verifications` | TRUST-001, 003, 004 | `verification_records` (R) | – |
| 18–20 | `GET /catalog/*` | PROF-001, SRCH-006 | `trades`, `skills`, `localities` (R) | – |
| 21 | `POST /media/uploads` | PROF-008, 009, JOB-012, VOICE-001 | `media_objects`, `consent_records` (R), `rate_limit_counters` | – |
| 22 | `POST /media/{id}/finalize` | PROF-009 | `media_objects`, `background_jobs` | – |
| 23 | `GET /media/{id}` | PROF-009 | `media_objects` (R) | – |
| 24 | `GET /worker/profile` | PROF-001…014 | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `localities`, `verification_records`, `reputation_aggregates`, `media_objects` (R) | – |
| 25–26 | `PUT/PATCH /worker/profile` | PROF-001, 002, 006, 011, 013, 014, VOICE-006 | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `consent_records` (R), `media_objects` (R) | *`voice_extractions`* (R) |
| 27 | `POST /worker/profile/publish` | PROF-003, 004 | `worker_profiles`, `consent_records` (R), `users` (R), `background_jobs` | – |
| 28–29 | `POST /worker/profile/pause`, `/resume` | PROF-006 | `worker_profiles` | – |
| 30 | `GET /worker/profile/preview` | PROF-005 | as #24 (R) | – |
| 31–32 | `GET/PUT /worker/availability` | PROF-011, 012, SRCH-008 | `worker_availability`, `background_jobs` | – |
| 33–34 | `GET/PUT /worker/unavailable-ranges` | PROF-011 | `worker_unavailable_ranges` | – |
| 35–38 | `/worker/portfolio[/{id}]` | PROF-007, 008, 010 | `portfolio_items`, `media_objects`, `assignments` (R) | – |
| 39–42 | `/worker/work-history[/{id}]` | PROF-007, 010 | `worker_work_history` | – |
| 43 | `POST /worker/voice-extractions` | VOICE-001, 002, 007 | `consent_records` (R), `media_objects`, `background_jobs` | *`voice_extractions`* |
| 44 | `GET /worker/voice-extractions/{id}` | VOICE-002, 005, 009 | – | *`voice_extractions`* (R) |
| 45 | `POST …/{id}/confirm` | VOICE-003, 004, 005 | `worker_profiles` + children (as #25) | *`voice_extractions`* |
| 46 | `POST …/{id}/abandon` | VOICE-008 | `media_objects`, `background_jobs` | *`voice_extractions`* |
| 47–48 | `GET/PUT /demand/profile` | TRUST-008 | `demand_profiles`, `reputation_aggregates` (R), `localities` (R) | – |
| 49 | `GET /jobs` | SRCH-002, 005, 007, 010, 012, JOB-011 | `jobs`, `job_positions`, `worker_*` (R), `reputation_aggregates` (R), `blocks` (R), `demand_profiles` (R) | *`match_events`* |
| 50 | `POST /jobs` | JOB-001, 003–006, 012, 014 | `jobs`, `job_positions`, `job_media`, `media_objects` (R), `localities` (R), `consent_records` (R) | – |
| 51 | `GET /jobs/{id}` | JOB-007, TRUST-008 | `jobs`, `job_positions`, `job_revisions`, `job_media`, `applications`, `offers`, `assignments` (R), `demand_profiles` (R) | – |
| 52 | `PATCH /jobs/{id}` | JOB-006, 007, 008, 009, 012 | `jobs`, `job_positions`, `job_revisions`, `job_media`, `assignments`, `background_jobs` | – |
| 53 | `POST /jobs/{id}/publish` | JOB-002, 003, 010, HIRE-004 | `jobs`, `job_revisions`, `job_positions`, `dispatch_rounds`, `offers`, `background_jobs` | *`match_events`* |
| 54 | `POST /jobs/{id}/close` | JOB-007 | `jobs`, `job_positions`, `applications`, `offers` | – |
| 55 | `POST /jobs/{id}/cancel` | JOB-007, HIRE-009 | `jobs`, `job_positions`, `applications`, `offers`, `assignments`, `assignment_events`, `background_jobs` | – |
| 56 | `POST /jobs/{id}/repost` | JOB-007 | `jobs`, `job_positions`, `job_revisions` (R) | – |
| 57 | `GET /jobs/{id}/dispatch` | HIRE-004, 005 | `jobs`, `dispatch_rounds`, `offers` (R) | *`match_events`* (R) |
| 58 | `GET /jobs/{id}/applications` | HIRE-003, SRCH-007 | `applications`, `worker_*`, `reputation_aggregates`, `verification_records`, `blocks` (R) | – |
| 59 | `GET /workers/search` | SRCH-001, 003, 004, 006–012, TRUST-010 | `worker_*`, `reputation_aggregates`, `verification_records`, `blocks`, `assignments`, `users`, `localities`, `match_configs` (R) | *`match_events`* |
| 60 | `GET /workers/{user_id}` | PROF-005, 010, 014, TRUST-003, REV-011 | `worker_*`, `portfolio_items`, `worker_work_history`, `verification_records`, `reputation_aggregates`, `reviews`, `blocks` (R) | – |
| 61 | `POST /matching/preview` | SRCH-003, JOB-002 | as #59 (R) | *`match_events`* |
| 62 | `GET /matching/explanations/…` | SRCH-007, 009 | `match_configs` (R) | *`match_events`* (R) |
| 63 | `POST /positions/{id}/applications` | HIRE-001 | `applications`, `job_positions`, `jobs`, `worker_profiles`, `blocks` (R), `background_jobs` | *`match_events`* |
| 64–65 | `GET /applications[/{id}]` | HIRE-002 | `applications`, `jobs`, `job_positions` (R) | – |
| 66 | `POST /applications/{id}/withdraw` | HIRE-002 | `applications` | – |
| 67–68 | `POST /applications/{id}/shortlist`, `/reject` | HIRE-003 | `applications`, `background_jobs` | – |
| 69 | `POST /applications/{id}/select` | HIRE-003, 006, 007, 008 | `applications`, `job_positions`, `jobs`, `assignments`, `assignment_events`, `blocks` (R), `background_jobs` | – |
| 70 | `POST /positions/{id}/offers` | HIRE-004, 015 | `offers`, `job_positions`, `jobs`, `worker_profiles`, `assignments` (R), `blocks` (R), `background_jobs` | – |
| 71–72 | `GET /offers[/{id}]` | HIRE-005 | `offers`, `jobs`, `job_positions` (R) | – |
| 73 | `POST /offers/{id}/accept` | HIRE-005, 006, 007 | `offers`, `job_positions`, `jobs`, `dispatch_rounds`, `assignments`, `assignment_events`, `worker_availability`, `background_jobs` | – |
| 74–75 | `POST /offers/{id}/decline`, `/cancel` | HIRE-005 | `offers`, `background_jobs` | – |
| 76–77 | `GET /assignments[/{id}]` | HIRE-008, 013, 014, JOB-009 | `assignments`, `assignment_events`, `job_revisions`, `jobs`, `review_rights`, `reviews`, `consent_records` (R) | – |
| 78 | `POST …/confirm` | HIRE-008, JOB-009 | `assignments`, `assignment_events`, `worker_availability`, `background_jobs` | – |
| 79 | `POST …/start` | HIRE-008, 011 | `assignments`, `assignment_events`, `jobs` | – |
| 80–81 | `POST …/completion`, `/completion/confirm` | HIRE-011, 012, REV-005, 006 | `assignments`, `assignment_events`, `jobs`, `review_rights`, `background_jobs` | – |
| 82 | `POST …/completion/dispute` | HIRE-011 | `assignments`, `assignment_events`, `reports` | – |
| 83 | `POST …/cancel` | HIRE-009, REV-013 | `assignments`, `assignment_events`, `job_positions`, `jobs`, `applications`, `background_jobs` | – |
| 84 | `POST …/no-show` | HIRE-010 | `assignments`, `assignment_events`, `reports` | – |
| 85 | `GET …/contact` | HIRE-013 | `assignments`, `users`, `consent_records` (R), `audit_logs` | – |
| 86–87 | `GET/PUT /assignments/{id}/review` | REV-001…008 | `review_rights`, `reviews`, `review_scores`, `background_jobs` | – |
| 88 | `POST /reviews/{id}/response` | REV-010 | `review_responses`, `reviews` (R) | – |
| 89 | `GET /users/{id}/reviews` | REV-011 | `reviews`, `review_scores`, `review_responses`, `reputation_aggregates` (R) | – |
| 90 | `POST /verification/{kind}/start` | TRUST-002, 003, 004, 005 | `verification_records`, `consent_records` (R) | – |
| 91–93 | `/blocks[/{user_id}]` | SRCH-010, TRUST-009 | `blocks`, `assignments` (R) | – |
| 94 | `POST /reports` | TRUST-009, JOB-013, REV-009 | `reports`, target tables (R), `background_jobs` | – |
| 95–96 | `GET /reports[/{id}]` | TRUST-009, HIRE-010 | `reports` (R) | – |
| 97 | `POST /reports/{id}/statement` | HIRE-010 | `report_notes`, `reports` (R) | – |
| 98–101 | `/notifications…` | (SAD §9.5) | – | *`notifications`* |
| 102–103 | `GET/POST /privacy/consents` | PROF-004, VOICE-007, HIRE-013 | `consent_records`, `worker_profiles`, `media_objects`, `verification_records` | *`voice_extractions`* |
| 104–106 | `/privacy/requests…` | AUTH-007 | `privacy_requests`, `media_objects`, `background_jobs`, `audit_logs` | *`notifications`* (R, export job) |
| 107 | `POST /analytics/events` | ADM-009 | – | *`product_events`* |
| 108 | `GET /admin/me` | ADM-012 | `admin_role_grants` (R) | – |
| 109–110 | `GET /admin/users[/{id}]` | ADM-001, 008 | `users`, `user_capabilities`, `worker_profiles`, `reputation_aggregates`, `reports`, `privacy_requests`, `auth_sessions` (R), `audit_logs` (phone lookup) | – |
| 111–113 | user suspension, session revoke | ADM-002 | `users`, `auth_sessions`, `worker_profiles`, `jobs`, `offers`, `applications`, `audit_logs` | – |
| 114–115 | admin assignment, contact reveal | ADM-001, HIRE-013 | `assignments`, `assignment_events`, `users`, `audit_logs` | – |
| 116–120 | admin jobs, job media | ADM-003, 004, JOB-013 | `jobs`, `job_revisions`, `job_media`, `offers`, `reports` (R), `audit_logs` | – |
| 121–122 | verification queue, decision | ADM-005, TRUST-006, 007 | `verification_records`, `audit_logs`, `background_jobs` | – |
| 123–128 | report queue … resolution | ADM-006, 007, HIRE-010, 011, REV-013 | `reports`, `report_notes`, `assignments`, `assignment_events`, `job_positions`, `audit_logs`, `background_jobs` | – |
| 129–133 | content moderation | ADM-004, REV-012 | `reviews`, `review_responses`, `portfolio_items`, `worker_work_history`, `audit_logs`, `background_jobs` | – |
| 134–136 | metrics, CSV export | ADM-009, 011 | live counts (R), `audit_logs` (export) | *`daily_metrics`*, *`product_events`* (R) |
| 137 | `GET /admin/audit-logs` | ADM-010 | `audit_logs` (R) | – |
| 138–140 | system overview, jobs, replay | ADM-009 | `background_jobs`, `worker_heartbeats` (R), `audit_logs` | *`api_request_stats`* (R) |
| 141–143 | match configs | SAD §15.6 | `match_configs`, `audit_logs` | – |
| 144–146 | admin roles | ADM-012 | `admin_role_grants`, `audit_logs` | – |
| 147 | `POST /admin/demo/reset` | SAD §22.11 | all (demo rows), `background_jobs`, `audit_logs` | all collections (demo docs) |
| 148–150 | health | SAD §22.9 | `alembic_version` (R) | ping |

### 31.3 Storage → endpoints

Every table and collection in DB §3.2 is reachable through the API or deliberately internal.

| Store | Table / collection | Written by endpoints | Read by endpoints | Internal only (jobs) |
|---|---|---|---|---|
| PG | `users` | #2, #6, #11–#14, #111–#112 | #5, #85, #109–#110 | `privacy.execute_deletion` |
| PG | `user_capabilities` | #7 | #5, #109 | – |
| PG | `admin_role_grants` | #145, #146 | every `/admin/*` (permission check), #108, #144 | CLI bootstrap |
| PG | `otp_challenges` | #1, #2 | – | `identity.purge_otp` |
| PG | `auth_sessions` | #2–#4, #9, #10, #113 | #8, sensitive routes | `identity.purge_sessions` |
| PG | `trades`, `skills`, `localities` | seeds only | #18–#20, profile and job validation | – |
| PG | `media_objects` | #21, #22, #43, #46, #104 | #23, every projection with photos | `media.process_image`, `voice.delete_audio`, `media.purge_expired` |
| PG | `worker_profiles`, `worker_trades`, `worker_skills` | #25–#29, #45, #103, #111 | #24, #30, #49, #59, #60 | – |
| PG | `worker_availability` | #32, #73, #78 | #31, #59 | `worker.expire_available_now` |
| PG | `worker_unavailable_ranges` | #34 | #33, #59 | – |
| PG | `worker_work_history` | #40–#42, #133 | #39, #60 | – |
| PG | `portfolio_items` | #36–#38, #132 | #35, #60 | – |
| PG | `demand_profiles` | #7, #48 | #47, job projections | – |
| PG | `jobs`, `job_positions` | #50, #52–#56, #69, #73, #83, #118–#119 | #49, #51, #57, #58 | `job.expire`, `dispatch.round_timeout` |
| PG | `job_revisions` | #52, #53 | #51, #77, #117 | – |
| PG | `job_media` | #50, #52, #120 | #51 | – |
| PG | `applications` | #63, #66–#69, #83 | #58, #64, #65 | `job.expire` |
| PG | `dispatch_rounds` | #53, #73 | #57 | `dispatch.round_timeout` |
| PG | `offers` | #53, #70, #73–#75 | #57, #71, #72 | `hiring.expire_offers` |
| PG | `assignments`, `assignment_events` | #69, #73, #78–#84, #128 | #76, #77, #114 | `hiring.expire_pending_assignments`, `hiring.auto_confirm_completion` |
| PG | `match_configs` | #142, #143 | #62, #141, every ranked call | – |
| PG | `verification_records` | #2, #90, #122, #103 | #17, badges in projections, #121 | `verification.mock_status_changed` |
| PG | `review_rights` | #81 (and auto-confirm job) | #86 | – |
| PG | `reviews`, `review_scores` | #87, #130 | #86, #89, #60, #129 | `reviews.publish_due` |
| PG | `review_responses` | #88, #131 | #89 | – |
| PG | `reputation_aggregates` | – (never written by a request) | rating summaries everywhere, #59 | `reputation.refresh` (after #81, #87, #128, #130) |
| PG | `blocks` | #92, #93 | #91, every visibility check | – |
| PG | `reports` | #82, #84, #94, #125, #127, #128 | #95, #96, #123, #124 | `report.opened` |
| PG | `report_notes` | #97, #126 | #124 | – |
| PG | `consent_records` | #103 | #102, consent checks | – |
| PG | `privacy_requests` | #13, #14, #104 | #5, #105, #106 | `privacy.export`, `privacy.execute_deletion` |
| PG | `audit_logs` | every admin write, #85, #10, #2 (admins), #3 (reuse) | #137 | `audit.purge_expired` |
| PG | `background_jobs` | outbox from many endpoints, #140 | #139 | worker |
| PG | `idempotency_records` | every ✓ endpoint | same | `core.purge_idempotency` |
| PG | `rate_limit_counters` | every RL endpoint | same | `core.purge_ratelimits` |
| Mongo | *`notifications`* | #100, #101 (read flags) | #98, #99, export | `notifications.send` (only writer of new docs) |
| Mongo | *`notification_preferences`* | #16 | #15 | – |
| Mongo | *`voice_extractions`* | #43, #45, #46, #103 | #44, #25 | `voice.transcribe`, `voice.abandon_stale` |
| Mongo | *`match_events`* | #49, #53, #59, #61, #63 | #57, #62 | TTL |
| Mongo | *`product_events`* | #107 | #135 | `analytics.track` |
| Mongo | *`daily_metrics`* | – | #134, #136 | `analytics.rollup_daily` |
| Mongo | *`api_request_stats`* | middleware (every request) | #138 | TTL |

**Result:** all 42 PostgreSQL tables and all 7 MongoDB business collections are accounted for. `worker_heartbeats` (SAD §22.9) is read by #138 and #150; it is not in DB §5 and is listed in §32.

### 31.4 SAD Appendix C rows

Every row of SAD Appendix C appears in §9 with the same method, path, auth, idempotency and rate limit, with these deliberate differences:

| SAD row | This document | Reason |
|---|---|---|
| `GET/PATCH /notification-preferences` | `GET/PUT /me/notification-preferences` (#15–#16) | API-D05, matches DB §6.2 |
| `POST /assignments/{id}/completion` (mark and confirm) | `/completion` + `/completion/confirm` (#80–#81) | API-D08 |
| `GET /applications?mine=true` | `GET /applications` (`mine=true` accepted) | Only mode |
| `GET /workers/{id}` | `GET /workers/{user_id}` | API-D04 (same route, the ID is defined as the user ID) |
| `POST/DELETE /blocks/{userId}` (no RL) | unchanged | – |
| `PUT /assignments/{id}/review` (no RL) | adds `review_submit` limiter | Abuse protection for free-text writes |

---
## 32. Changes this document requires in the SAD and DB documents

Nothing below changes a product decision. These are the edits needed so the three documents agree (suggested for SAD v0.3 and DB v1.1).

### 32.1 SAD

| SAD section | Change |
|---|---|
| Appendix C | Replace with §9 of this document (150 operations; 32 marked **[NEW]**) |
| §16.6 HTTP conventions | Add the `Idempotent-Replayed` response header (§3.4); add signed cursors with a 24 h lifetime (§3.5); state that request/response JSON is `snake_case` (API-D01) |
| §16.8 Error codes | Add `INVALID_CURSOR`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_IN_PROGRESS`, `CSRF_FAILED`, `ACCOUNT_DEACTIVATED`, `JOB_NOT_OPEN`, `OFFER_ALREADY_SENT`, `RESPONSE_ALREADY_SUBMITTED`, `DELETION_ALREADY_SCHEDULED`, `MEDIA_NOT_READY`, `LAST_SUPER_ADMIN`, `MATCH_CONFIG_ACTIVE`, `JOB_INCOMPLETE`, `SERVICE_OVERLOADED`; add the field error codes of §6.2 |
| §11.13 example docstring | `Conflict(INVALID_STATE)` → `Conflict(INVALID_STATE_TRANSITION)` (API-D03) |
| §12.8 route map | `/notifications`, `/settings/*` rows: preferences at `/me/notification-preferences`; dashboard rows already use `GET /assignments?role=…` (now documented in §18.12) |
| §13.9 Assignment table | `COMPLETION_PENDING → COMPLETED` "other participant confirms" is `POST /assignments/{id}/completion/confirm` (API-D08) |
| §19.10 | Add `POST /me/sessions/revoke-all` as the route for "revoking all sessions"; REAUTH flow through `/auth/otp/*` with `purpose: "REAUTH"` (API-D09) |
| §19.11 Rate limits | Add limiters `otp_resend`, `otp_verify_ip`, `review_submit`, `beacon`, `admin_phone_lookup` (§7); add `GET /workers/{id}` and `POST /matching/preview` to `search`, `POST /jobs/{id}/repost` to `job_create` |
| §23.10 Environment variables | Add `CURSOR_KEY` (secret, signs cursors), `COOKIE_SECURE` (default true; false only in local), `VOICE_QUEUE_MAX` (default 20), `MEDIA_URL_TTL_SECONDS` (900) |
| §22.9 | `worker_heartbeats` table is referenced but not defined in DB §5 (see 32.2) |

### 32.2 DB document

| DB section | Change | Why |
|---|---|---|
| §4.2, §6.2 | Error code `VERSION_CONFLICT` → `STALE_VERSION` | API-D02 |
| §5.7 `jobs` | Add `description TEXT CHECK (char_length(description) <= 2000)` (current-revision copy, like `title`) | A `DRAFT` has no revision yet, so the description of a draft had nowhere to live |
| §5.7 `job_positions.benefits` | Values `PROVIDED` / `NOT_PROVIDED` instead of the worker-side `REQUIRED` / `PREFERRED` / `NOT_NEEDED` | API-A04: a job provides a benefit; a worker requires one |
| §5.8 `offers` | Add `message TEXT CHECK (char_length(message) <= 300)` and `decline_reason TEXT` | §18.7 and §18.11 |
| §5.8 `offers.cancel_reason` | Make it a coded `CHECK (cancel_reason IN ('FILLED','OWNER_CANCELLED','JOB_CANCELLED'))` | Matches `OfferOut.cancel_reason` |
| §5.2 `auth_sessions` | Add `device_label TEXT CHECK (char_length(device_label) <= 60)` | `GET /me/sessions` (§10.8) shows it |
| §5.10 `report_notes` | Add `author_kind TEXT NOT NULL DEFAULT 'ADMIN' CHECK (author_kind IN ('ADMIN','SUBJECT'))` | API-A14: the accused party's statement |
| §5.4 `media_objects` | Retention: `PENDING_UPLOAD` rows older than 24 h are purged by `media.purge_expired` | §12.1 |
| §5.12 (new) | Add `worker_heartbeats(worker_id TEXT PRIMARY KEY, queues TEXT[] NOT NULL, last_seen TIMESTAMPTZ NOT NULL)` | SAD §22.9 uses it; DB §5 does not define it |
| §6.1 | `GET /notifications/unread-count`, `POST /notifications/{id}/read`, `POST /notifications/read-all` are the only API writers of `is_read`/`read_at` | Clarifies ownership |
| §6.2 | `expected_version = 0` means "first save" (insert) | §22.6; DB used `None` |

---

## 33. Assumptions and open questions

### 33.1 Assumptions (defaults this document chose; change any of them freely)

| ID | Assumption | Where | If changed |
|---|---|---|---|
| API-A01 | Changing the phone number is **not** in the MVP. A user who changes numbers contacts support or creates a new account. | §4.6 | Add `POST /me/phone-change` (REAUTH on old number + OTP on new number) |
| API-A02 | Public projections show only `VERIFIED`, `PENDING`, `NOT_STARTED` badge states; `REJECTED`/`EXPIRED`/`REVOKED` appear as `NOT_STARTED` to others. | §8.3 | Badge serializer only |
| API-A03 | Public display names are shortened to first name + last initial ("Ramesh K."); the full name is shown to the owner and to a confirmed counterparty. | §8.6, §17.2 | Projection only |
| API-A04 | Job benefits use `PROVIDED` / `NOT_PROVIDED`. | §16.2 | DB change in §32.2 |
| API-A05 | A capability cannot be removed in the MVP; users pause instead. | §10.7 | Add `DELETE /me/capabilities/{capability}` with an `ACTIVE_ASSIGNMENTS` check |
| API-A06 | A deactivated account may only reactivate, read its own data and use privacy endpoints. | §10.11 | Middleware rule |
| API-A07 | `business_name` is required for `CONTRACTOR` and `EMPLOYER` demand profiles. | §15.2 | Validation only |
| API-A08 | Job expiry: Instant 2 h (SAD), Project default 14 days (max 30, never after start), Employment default 30 days (max 60). | §16 | `jobs/domain.py` constants |
| API-A09 | Instant jobs cannot be edited after publish (cancel and repost instead). | §16.4 | Allow non-material edits |
| API-A10 | Applying requires the position's trade and minimum experience; distance and availability only affect ranking. | §18.1 | Add hard filters to apply |
| API-A11 | During active Instant dispatch, workers cannot apply; applications and invitations open only when dispatch falls back. | §18.1, §18.7 | Allow both paths in parallel (SAD §13.7 calls 13.3 a fallback, so this follows it) |
| API-A12 | "Start" is allowed from 2 hours before `start_at`. | §18.15 | Constant |
| API-A13 | A second open report on the same target by the same reporter returns the existing report. | §21.3 | Allow duplicates |
| API-A14 | The accused party's no-show/dispute statement is stored as a `report_notes` row with `author_kind = SUBJECT`, visible only to admins. | §21.6 | Separate table |
| API-A15 | Privacy `CORRECTION` requests are handled by support from the admin user page; there is no separate correction queue in the MVP. | §23.3 | Add an admin queue |
| API-A16 | Admins cannot search users by name, only by ID, exact phone (audited) and filters. | §25.2 | Add `q=` with audit |
| API-A17 | The "operational subset" of `analytics.read` (SAD §19.12) is: report resolution time, API success rate, position fill rate. | §25.9 | Constant list |

### 33.2 Open questions for the team

These are genuinely undecided by the Report, the SAD or the DB document. The document works with the default shown; nothing is blocked.

| ID | Question | Default used |
|---|---|---|
| Q-1 | Should workers be able to change their phone number in the MVP? | No (API-A01) |
| Q-2 | During Instant dispatch, should nearby workers also be able to apply directly, or only the five who received offers? | Only offered workers until fallback (API-A11) |
| Q-3 | Should public profiles show the worker's full name or "First L."? The Report's prototype screenshots are not available to check. | "First L." (API-A03) |
| Q-4 | Do privacy correction requests need their own admin queue for the demo? | No (API-A15) |
| Q-5 | Should `GET /workers/{user_id}` be rate-limited with search (prevents scraping profiles one by one) even though it is also opened from notifications? | Yes, `search` limiter (60/min is far above normal use) |

---

*End of document.*
