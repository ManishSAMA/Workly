# `privacy` module

**Responsibility:** Consent records, data export, account deletion requests.

| | |
|---|---|
| API routes (`/api/v1` …) | `/privacy/consents, /privacy/requests*, /me/deletion-requests*` (API Design §23, 10.12) |
| PostgreSQL tables | `consent_records`, `privacy_requests` |
| MongoDB collections | none |
| Model classes | `ConsentRecord`, `PrivacyRequest` |
| Background jobs handled | `privacy.execute_deletion`, `privacy.export` |
| Public interface (`public.py`) | `has_consent`, `record_consent` |
| May call | identity, workers, jobs, hiring, reviews, notifications, audit |

## Rules

- Other modules import **only** `public.py` (SAD §9.5). Routers may also use `app.modules.identity.deps`.
- `domain.py` is pure: no FastAPI, SQLAlchemy or PyMongo imports (checked by import-linter).
- Each public function in `service.py` owns one transaction and enqueues its side effects as jobs.

## Status

Built. Consents, a JSON export of a person's own data, and account deletion with a waiting period
(`deletion.py`, run by the hourly `privacy.execute_deletions` job).
