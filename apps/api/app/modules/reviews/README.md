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

MVP built (2026-12-03). PUT /assignments/{id}/review (one overall score 1-5 + comment, both directions), GET /users/{id}/reviews. Reputation: prior 4.0, m = 5 (reputation.py).
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
