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

MVP built (2026-12-03). GET /catalog/trades, /catalog/skills, /catalog/localities (fuzzy name search or nearest to a point).
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
