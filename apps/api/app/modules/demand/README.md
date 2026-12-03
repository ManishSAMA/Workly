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

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
