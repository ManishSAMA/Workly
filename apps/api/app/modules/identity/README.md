# `identity` module

**Responsibility:** Accounts, phone OTP sign-in, sessions, capabilities (worker, demand) and admin roles.

| | |
|---|---|
| API routes (`/api/v1` …) | `/auth/*, /me, /me/capabilities/*, /me/sessions/*, /me/deactivation` (API Design §10) |
| PostgreSQL tables | `users`, `user_capabilities`, `admin_role_grants`, `otp_challenges`, `auth_sessions` |
| MongoDB collections | none |
| Model classes | `User`, `UserCapability`, `AdminRoleGrant`, `OtpChallenge`, `AuthSession` |
| Background jobs handled | `identity.purge_otp`, `identity.purge_sessions` |
| Public interface (`public.py`) | `get_current_principal`, `require_capability`, `require_permission`, `require_recent_auth`, `revoke_all_sessions` (still stubs, see Status) |
| May call | demand (`create_default_profile`, `has_profile`), verification (`record_phone_verified`), privacy (`pending_consents`, `deletion_scheduled_for`), workers (`has_worker_profile`), audit, notifications |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Files

| File | What is in it |
|---|---|
| `router.py` | The 10 routes below. Sets and clears cookies; nothing else. |
| `service.py` | Use cases: `request_otp`, `verify_otp`, `refresh`, `sign_out`, `get_me`, `update_me`, `add_capability`, `list_sessions`, `revoke_session`. Each docstring lists its error codes. |
| `repository.py` | SQLAlchemy queries (users, capabilities, admin grants, challenges, sessions). |
| `tokens.py` | Access JWT, refresh secret, OTP and phone hashing, cookie helpers, CSRF check. |
| `domain.py` | Pure rules: phone normalisation, display-name check, Accept-Language → locale, User-Agent → "Chrome on Android". |
| `deps.py` | `current_principal`, `optional_principal`, `require_capability`, `require_permission`. |

## Endpoints built

| Route | Notes |
|---|---|
| `POST /auth/otp/request` | 202. Same answer for known and unknown numbers. Limits: `otp_request_ip`, `otp_request_phone`, `otp_resend`. `dev_code` only with `OTP_MOCK_ECHO=true`. `REAUTH` (step-up) supported. |
| `POST /auth/otp/verify` | Attempts committed before the compare; 5 attempts per challenge. First sign-in creates the user and a PHONE verification record. Sets `workly_rt` + `workly_csrf`. Limit `otp_verify_ip`. |
| `POST /auth/refresh` | CSRF double-submit; rotation; 10 s grace for a second tab; replay after the grace revokes the session (`ROTATION_REUSE`); idle 7 d / absolute 30 d. Failed refresh clears the cookies. Limit `refresh` per session. |
| `POST /auth/sign-out` | 204, idempotent, clears cookies. |
| `GET /me`, `PATCH /me` | Owner projection. PATCH checks `expected_version` (`409 STALE_VERSION`). |
| `POST /me/capabilities/{worker,demand}` | Idempotency-Key required. `demand` creates the demand profile. Returns a fresh access token. |
| `GET /me/sessions`, `DELETE /me/sessions/{id}` | Active sessions; revoke one (`404 SESSION_NOT_FOUND`). |

Tests: `tests/api/test_auth.py`, `tests/api/test_refresh.py` (real PostgreSQL; skipped if it is not running).

## Deviations from the design documents

- **[IMPL-01] `phone` in `POST /auth/otp/verify`.** `otp_challenges` stores only `phone_hash`, so on a first sign-in
  the server cannot create `users.phone_e164` from the challenge alone. The client sends the number again; it must hash
  to the challenge's `phone_hash` or the answer is `401 OTP_INVALID`. Chosen over storing the raw number in
  `otp_challenges` so no extra copy of the phone sits in the database. Required for `SIGN_IN`, ignored for `REAUTH`.
- **Module dependencies.** API §10.2/§10.5 need identity to write the PHONE verification record and read consents,
  profiles and pending deletions, but SAD §9.6 draws no arrows out of identity. These calls go through each module's
  `public.py` and are read-only except `record_phone_verified`.
- **Session check on bearer routes.** `current_principal` only verifies the JWT. Identity's own routes also check that
  the session is not revoked and the account is not suspended (`service._active_user`). Other modules will get the
  same check through `session_guard` (API §4.7) when they are built.

## Not built yet

`POST /me/sessions/revoke-all`, deactivation, deletion requests, `CONSENT_REQUIRED` enforcement, admin audit on
sign-in (logged for now, `audit` module pending), the `public.py` functions other modules will use, and the
`identity.purge_otp` / `identity.purge_sessions` jobs.
