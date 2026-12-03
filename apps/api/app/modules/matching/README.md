# `matching` module

**Responsibility:** Worker search, job feed ranking, match explanations, match configuration versions, match telemetry.

| | |
|---|---|
| API routes (`/api/v1` …) | `/workers/search, /workers/{user_id}, /matching/preview, /matching/explanations/*` (API Design §17) |
| PostgreSQL tables | `match_configs` |
| MongoDB collections | `match_events` |
| Model classes | `MatchConfig`, `MatchEventDoc` |
| Background jobs handled | `matching.purge_events` |
| Public interface (`public.py`) | `rank_workers_for_position`, `rank_jobs_for_worker`, `top_candidates_for_dispatch` |
| May call | workers, jobs, reviews, verification, safety (read-only) |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

MVP built (2026-12-03). rank_candidates(): PostGIS candidate query (SAD §15.9) + explainable score (SAD §15.8, scoring.py). GET /positions/{id}/candidates. Regression test: tests/test_report_table_5_1.py.
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
