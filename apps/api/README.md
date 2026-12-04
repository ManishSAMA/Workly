# Workly API (`apps/api`)

FastAPI modular monolith over PostgreSQL 16 + PostGIS and MongoDB 8.
Architecture: `docs/architecture/` (SAD v0.2, Database Design v1.0, API Design v1.0, Folder Structure v1.0).

## Run on your machine (hot reload)

```bash
# from the repository root: start only the data services
cp .env.example .env
cp docker-compose.override.example.yml docker-compose.override.yml   # exposes MongoDB/MinIO ports
docker compose up -d db mongo minio minio-init

# then, in apps/api
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head                    # PostgreSQL schema (42 tables)
python -m app.infra.mongo.migrate       # MongoDB collections, validators, indexes
python -m seeds catalog                 # trades, skills, localities
uvicorn app.main:app --reload           # http://localhost:8000/api/v1/docs
```

`GET http://localhost:8000/api/v1/health/ready` should return `{"status": "ok", ...}`.

## OTP delivery

Set `OTP_PROVIDER=wati` to send sign-in codes through WATI, or `OTP_PROVIDER=whatsapp` for Meta
WhatsApp Cloud API. Required variables are listed in `/.env.example`. For WATI, set `WATI_API_KEY`,
`WATI_BASE_URL`, `WATI_OTP_TEMPLATE_NAME`, and `WATI_OTP_PARAMETER_NAME` to the exact template
variable name.

## Test and lint

```bash
pytest              # tests that need no database run anywhere
ruff check . && ruff format --check .
lint-imports        # module boundary contracts (pyproject.toml)
```

## Layout

| Path | What |
|---|---|
| `app/main.py` | `create_app()`: lifespan, middleware, error handlers, routers |
| `app/worker.py` | Background worker: job consumers + scheduler |
| `app/api_router.py` | Mounts every module router under `/api/v1` |
| `app/core/` | Config, errors, middleware, security, pagination … (no business logic) |
| `app/infra/` | PostgreSQL, MongoDB, job queue, storage, OTP, voice, images adapters |
| `app/modules/<m>/` | The 17 business modules (+ `health`), all with the same file template |
| `migrations/` | Alembic. `0001_initial` runs `migrations/sql/0001_initial.sql` (DB §5 verbatim) |
| `seeds/` | `python -m seeds catalog|demo|all` |
| `tests/` | Cross-cutting tests (architecture, API contract, …) |

## Add a module feature

1. Document the endpoint in the API Design doc first.
2. `schemas.py` (request/response) → `domain.py` (rules) → `models.py` + `repository.py` → `service.py` → `router.py`.
3. Register new ORM models in `app/infra/db/registry.py`; new job handlers in the module's `handlers.py`.
4. Tests in `app/modules/<m>/tests/`. See `docs/guides/adding-a-backend-module.md`.
