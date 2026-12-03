# `workers` module

**Responsibility:** Worker profile, trades and skills, availability and available-now, unavailable ranges, portfolio, self-declared work history.

| | |
|---|---|
| API routes (`/api/v1` …) | `/worker/profile*, /worker/availability, /worker/unavailable-ranges, /worker/portfolio*, /worker/work-history*` (API Design §13) |
| PostgreSQL tables | `worker_profiles`, `worker_trades`, `worker_skills`, `worker_availability`, `worker_unavailable_ranges`, `worker_work_history`, `portfolio_items` |
| MongoDB collections | none |
| Model classes | `WorkerProfile`, `WorkerTrade`, `WorkerSkill`, `WorkerAvailability`, `WorkerUnavailableRange`, `WorkerWorkHistory`, `PortfolioItem` |
| Background jobs handled | `worker.profile_published`, `worker.availability_changed`, `worker.expire_available_now`, `workers.expire_available_now (scheduled)` |
| Public interface (`public.py`) | `get_public_profile`, `get_matching_projection`, `record_completed_assignment`, `recompute_work_history`, `apply_voice_suggestions` |
| May call | catalog, media, verification, reviews |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

MVP built (2026-12-03). GET/PUT /worker/profile, publish/pause, PUT /worker/availability, POST/DELETE /worker/portfolio, GET /workers/{user_id} (public profile, snapped location only).
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
