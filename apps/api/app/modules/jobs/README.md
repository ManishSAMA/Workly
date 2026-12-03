# `jobs` module

**Responsibility:** Jobs, revisions, positions, job photos; publish, close, cancel, repost, expiry.

| | |
|---|---|
| API routes (`/api/v1` …) | `/jobs, /jobs/{id}, /jobs/{id}/publish|close|cancel|repost|dispatch|applications` (API Design §16) |
| PostgreSQL tables | `jobs`, `job_revisions`, `job_positions`, `job_media` |
| MongoDB collections | none |
| Model classes | `Job`, `JobRevision`, `JobPosition`, `JobMedia` |
| Background jobs handled | `job.published`, `job.expire`, `jobs.expire_jobs (scheduled)` |
| Public interface (`public.py`) | `get_position_for_hiring`, `reserve_opening`, `release_opening`, `get_revision`, `get_job_summary` |
| May call | catalog, demand, media, matching, notifications, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
