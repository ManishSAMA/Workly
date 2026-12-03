# `reviews` module

**Responsibility:** Review rights, blind double reviews, responses, reputation aggregates.

| | |
|---|---|
| API routes (`/api/v1` …) | `/assignments/{id}/review, /reviews/{id}/response, /users/{id}/reviews` (API Design §19) |
| PostgreSQL tables | `review_rights`, `reviews`, `review_scores`, `review_responses`, `reputation_aggregates` |
| MongoDB collections | none |
| Model classes | `ReviewRight`, `Review`, `ReviewScore`, `ReviewResponse`, `ReputationAggregate` |
| Background jobs handled | `reviews.publish_due`, `reputation.refresh` |
| Public interface (`public.py`) | `create_review_rights`, `get_reputation` |
| May call | hiring, notifications, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
