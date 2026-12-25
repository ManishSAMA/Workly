# `safety` module

**Responsibility:** Blocks between users, reports, report notes and statements.

| | |
|---|---|
| API routes (`/api/v1` …) | `/blocks*, /reports*` (API Design §21) |
| PostgreSQL tables | `blocks`, `reports`, `report_notes` |
| MongoDB collections | none |
| Model classes | `Block`, `Report`, `ReportNote` |
| Background jobs handled | `report.opened` |
| Public interface (`public.py`) | `is_blocked_between`, `blocked_ids_for` |
| May call | notifications, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Built. Blocks hide both people from each other in search, matching, offers and feeds. Reports go to the
admin queue (`/admin/reports`), and the reporter sees the outcome under `/reports`.
