# `voice` module

**Responsibility:** Voice-assisted onboarding: start extraction, poll status, confirm, abandon.

| | |
|---|---|
| API routes (`/api/v1` …) | `/worker/voice-extractions*` (API Design §14) |
| PostgreSQL tables | none |
| MongoDB collections | `voice_extractions` |
| Model classes | `VoiceExtractionDoc` |
| Background jobs handled | `voice.transcribe`, `voice.delete_audio`, `voice.abandon_stale`, `voice.purge_old` |
| Public interface (`public.py`) | `start_extraction`, `get_extraction` |
| May call | media, workers, catalog |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Skeleton only. The tables/collections already exist (Alembic `0001_initial`, Mongo `m0001_initial`);
endpoints, ORM classes and use cases are added when this module is built (SAD §27.8 order).
