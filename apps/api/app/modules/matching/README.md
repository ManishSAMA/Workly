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

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
