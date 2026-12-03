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

MVP built (2026-12-03). POST /jobs (draft + revision 1), POST /jobs/{id}/publish (INSTANT starts dispatch), /cancel, GET /jobs?view=mine|feed, GET /jobs/{id}.
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
