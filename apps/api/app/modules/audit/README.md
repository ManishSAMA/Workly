# `audit` module

**Responsibility:** Append-only audit log for privileged actions.

| | |
|---|---|
| API routes (`/api/v1` …) | `none (read through /admin/audit-logs)` (API Design §-) |
| PostgreSQL tables | `audit_logs` |
| MongoDB collections | none |
| Model classes | `AuditLog` |
| Background jobs handled | `audit.purge_expired` |
| Public interface (`public.py`) | `record` |
| May call | none |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
