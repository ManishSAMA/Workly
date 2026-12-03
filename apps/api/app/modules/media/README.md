# `media` module

**Responsibility:** Presigned uploads, finalisation, image processing, presigned downloads (15 minutes, API-D12), deletion.

| | |
|---|---|
| API routes (`/api/v1` …) | `/media/uploads, /media/{id}/finalize, /media/{id}` (API Design §12) |
| PostgreSQL tables | `media_objects` |
| MongoDB collections | none |
| Model classes | `MediaObject` |
| Background jobs handled | `media.process_image`, `media.purge_expired` |
| Public interface (`public.py`) | `create_upload`, `finalize_upload`, `presigned_get`, `schedule_delete` |
| May call | audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

MVP built (2026-12-03). POST /media (multipart upload: checked, EXIF stripped, re-encoded, stored in the private Supabase bucket) and GET /media/{id} (15-minute signed URL). Each picture has owner_id plus worker_profile_id (employee) or demand_profile_id (client) as foreign keys (migration 0002).
The MVP uses hand-written SQL (app/infra/db/sql.py) instead of ORM classes; files not listed above are still skeletons.
