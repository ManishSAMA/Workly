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

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
