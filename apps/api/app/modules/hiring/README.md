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

MVP built (2026-12-03). Instant dispatch (top 5 offered, first to accept wins, lazy expiry and fallback to the ranked list), offers from the ranked list, applications, assignments (start, complete, cancel, contact). See service.py header.
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
