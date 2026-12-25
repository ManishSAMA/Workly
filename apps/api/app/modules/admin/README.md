# `admin` module

**Responsibility:** The admin API. Owns no data; every action calls another module's public.py and then audit.record.

| | |
|---|---|
| API routes (`/api/v1` …) | `/admin/* (sub-routers per area)` (API Design §25) |
| PostgreSQL tables | none |
| MongoDB collections | none |
| Model classes | none |
| Background jobs handled | `demo.reset` |
| Public interface (`public.py`) | none (never called by other modules) |
| May call | every module's public.py, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Built. Users, jobs, verification, reports, reviews, metrics, audit log, roles, system queue and the
read-only matching weights. Every write needs a reason and lands in the audit log.
