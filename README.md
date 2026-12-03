# Workly

A hyperlocal marketplace that connects skilled and semi-skilled workers (plumbers, electricians,
carpenters …) with households and businesses nearby. Workers can build their profile by voice in
Hindi or English; people hiring see ranked, explained matches and can hire in minutes.

**Stack:** FastAPI modular monolith (Python 3.12) · PostgreSQL 16 + PostGIS · MongoDB 8 ·
Next.js (App Router) + Tailwind CSS + Motion · Docker Compose · Caddy.

## Prerequisites

| Tool | Version |
|---|---|
| Docker + Compose | Docker 24+, Compose v2 |
| Python | 3.12 (only for running the API outside Docker) |
| Node.js | 22 LTS (only for running the web app outside Docker) |

## Quick start (everything in Docker)

```bash
cp .env.example .env          # change the change-me-* secrets for anything beyond your laptop
docker compose up --build
```

Open **https://workly.localhost** (accept the local certificate once).
API docs: https://workly.localhost/api/v1/docs · Health: https://workly.localhost/api/v1/health/ready

## Development with hot reload

See [docs/guides/local-setup.md](docs/guides/local-setup.md). In short:

```bash
cp .env.example .env && cp docker-compose.override.example.yml docker-compose.override.yml
make infra                    # PostgreSQL, MongoDB, MinIO in Docker
make migrate && make seed     # schema + catalog data (after installing the API, see the guide)
make api                      # terminal 1: http://localhost:8000/api/v1/docs
make web                      # terminal 2: http://localhost:3000
```

`make help` lists every command.

## Repository layout

```text
apps/api/     FastAPI backend: app/core, app/infra, app/modules (17 modules + health), migrations, seeds
apps/web/     Next.js frontend: src/app (routes), src/features, src/components (ui, motion, layout)
infra/        Caddyfile, database init scripts, MinIO init, ops scripts
docs/         Architecture documents, ADRs, guides, runbooks, OpenAPI export, report
scripts/      Developer helpers (OpenAPI export, type generation, scaffolders)
load/         k6 load tests
```

Where every file goes and why: [docs/architecture/Workly_Folder_Structure_v1.0.md](docs/architecture/Workly_Folder_Structure_v1.0.md).

## What is built so far

| Area | Status |
|---|---|
| Docker Compose stack (db, mongo, minio, migrate, api, worker, web, caddy) | Ready |
| PostgreSQL schema: all 42 tables from the Database Design, via Alembic `0001_initial` | Ready |
| MongoDB: 7 collections with validators and indexes, via the migration runner | Ready |
| Backend core: config, error envelope, middleware (size limit, correlation ID, security headers, logging), JWT helpers, pagination | Ready |
| Rate limits (all limiters of API §7, PostgreSQL fixed windows) and Idempotency-Key handling (API §3.7) | Ready |
| **`identity`: OTP sign-in, refresh rotation with reuse detection, sign-out, `/me`, add worker/hire role, signed-in devices** | **Ready, tested against PostgreSQL** |
| Background job queue (outbox) + worker + scheduler | Ready |
| Health endpoints `/health/live`, `/health/ready` | Ready |
| The other 16 business modules | Skeletons with documented files; endpoints come next (SAD §27.8 order) |
| Web: responsive shells, motion system, EN/HI, landing, worker dashboard, dispatch radar | Ready (sample data where noted) |
| **Web: sign-in, verify code (demo code banner), session restore on reload, route guards, account page (name, language, roles), signed-in devices, sign-out** | **Ready, wired to the API** |
| Web: the other routes from Folder Structure §9.2 | Placeholders naming their endpoints |

**Next step:** `catalog` + `workers` + `demand` (Folder Structure §17, step 5). Identity items still open: Terms/Privacy
consent screen and `CONSENT_REQUIRED` enforcement, revoke-all, deactivation and deletion, admin audit on sign-in.

## Documentation

Start at [docs/README.md](docs/README.md). Contributing rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## Demo accounts

Sign in with any valid Indian mobile number (10 digits starting 6–9). The first sign-in creates the account.
With `OTP_MOCK_ECHO=true` (the default in `.env.example` for local/demo) the code is shown on the verify screen
under "Demo code" and also written to the API log. Seeded demo accounts come with `seeds/demo.py`.
