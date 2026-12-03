# `notifications` module

**Responsibility:** In-app inbox and notification preferences.

| | |
|---|---|
| API routes (`/api/v1` …) | `/notifications*, /me/notification-preferences` (API Design §22) |
| PostgreSQL tables | none |
| MongoDB collections | `notifications`, `notification_preferences` |
| Model classes | `NotificationDoc`, `NotificationPreferencesDoc` |
| Background jobs handled | `notifications.send` |
| Public interface (`public.py`) | `enqueue` |
| May call | privacy (has_consent) |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

MVP built (2026-12-03). In-app notifications in PostgreSQL (migration 0002): GET /notifications, /unread-count, POST /{id}/read, /read-all.
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
