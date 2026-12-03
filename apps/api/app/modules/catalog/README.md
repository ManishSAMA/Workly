# `catalog` module

**Responsibility:** Read-only reference data: trades, skills, localities.

| | |
|---|---|
| API routes (`/api/v1` …) | `/catalog/trades, /catalog/skills, /catalog/localities` (API Design §11) |
| PostgreSQL tables | `trades`, `skills`, `localities` |
| MongoDB collections | none |
| Model classes | `Trade`, `Skill`, `Locality` |
| Background jobs handled | none |
| Public interface (`public.py`) | `get_trade`, `resolve_locality`, `list_trades` |
| May call | none |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
