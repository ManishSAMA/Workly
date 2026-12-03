# `demand` module

**Responsibility:** The hiring side's profile (household or business).

| | |
|---|---|
| API routes (`/api/v1` …) | `/demand/profile` (API Design §15) |
| PostgreSQL tables | `demand_profiles` |
| MongoDB collections | none |
| Model classes | `DemandProfile` |
| Background jobs handled | none |
| Public interface (`public.py`) | `get_public_demand_summary`, `create_default_profile` |
| May call | catalog |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

MVP built (2026-12-03). GET/PUT /demand/profile.
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
