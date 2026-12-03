# `analytics` module

**Responsibility:** Product events, daily metric rollups, per-minute API request stats.

| | |
|---|---|
| API routes (`/api/v1` …) | `/analytics/events` (API Design §24) |
| PostgreSQL tables | none |
| MongoDB collections | `product_events`, `daily_metrics`, `api_request_stats` |
| Model classes | `ProductEventDoc`, `DailyMetricsDoc`, `ApiRequestStatsDoc` |
| Background jobs handled | `analytics.track`, `analytics.rollup_daily`, `analytics.purge_request_stats` |
| Public interface (`public.py`) | `track`, `record_request_stat` |
| May call | none |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
