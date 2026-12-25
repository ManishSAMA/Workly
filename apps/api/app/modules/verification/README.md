# `verification` module

**Responsibility:** Mock verification records and trust badges (labelled DEMO in the MVP).

| | |
|---|---|
| API routes (`/api/v1` …) | `/me/verifications, /verification/{kind}/start` (API Design §20) |
| PostgreSQL tables | `verification_records` |
| MongoDB collections | none |
| Model classes | `VerificationRecord` |
| Background jobs handled | `verification.mock_status_changed` |
| Public interface (`public.py`) | `get_badges` |
| May call | notifications, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Built in demo form: a person asks, an admin decides by hand. No documents are collected and the badge
says "Demo verified". A real provider plugs in behind `POST /verification/{kind}/start`.
