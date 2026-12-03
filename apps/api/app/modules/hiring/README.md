# `hiring` module

**Responsibility:** Applications, offers, instant dispatch rounds, assignments and their full lifecycle.

| | |
|---|---|
| API routes (`/api/v1` …) | `/positions/{id}/applications|offers, /applications*, /offers*, /assignments* (except review)` (API Design §18) |
| PostgreSQL tables | `applications`, `dispatch_rounds`, `offers`, `assignments`, `assignment_events` |
| MongoDB collections | none |
| Model classes | `Application`, `DispatchRound`, `Offer`, `Assignment`, `AssignmentEvent` |
| Background jobs handled | `dispatch.round_timeout`, `assignment.completed`, `hiring.expire_pending_assignments`, `hiring.expire_offers`, `hiring.auto_confirm_completion` |
| Public interface (`public.py`) | `create_assignment_from_selection`, `is_participant`, `get_assignment_participants`, `get_assignment` |
| May call | jobs, workers, reviews, safety, notifications, audit, identity, matching |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
