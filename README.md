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
| **MVP marketplace (2026-12-03)**: catalog, media upload to Supabase Storage, worker and hirer profiles, jobs, ranked matching with explanations, instant dispatch (top 5, first to accept wins), offers from the ranked list, applications, assignments, reviews (one score, prior 4.0, m = 5), in-app notifications | **Ready** |
| Database and pictures on **Supabase** (PostgreSQL + PostGIS, private Storage bucket, row-level security on) | Ready, see [the setup guide](docs/guides/mvp-setup-supabase-and-sms.md) |
| OTP made and checked by FastAPI; delivered to the log (dev) or as SMS through an Android phone gateway (demo) | Ready |
| Web: worker profile, live offers, job feed, post job, job page with dispatch radar + ranked list, assignments with reviews, inbox | Ready: responsive (phone bottom tabs, tablet rail, desktop sidebar), live offer countdown, dispatch radar with live answers, score legend, loading and empty states |
| Voice input, verification, safety reports, privacy requests, admin | Not in the MVP (skeletons only) |

**Start here:** [docs/guides/mvp-setup-supabase-and-sms.md](docs/guides/mvp-setup-supabase-and-sms.md).
Known MVP shortcuts (each marked `shortcut:` in the code): offers expire when read rather than by a
scheduler; accepting an offer confirms the hire directly; scheduled jobs ignore date-range unavailability;
web screens use hand-written API types and English text.

## Documentation

Start at [docs/README.md](docs/README.md). Contributing rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## Demo accounts

Sign in with any valid Indian mobile number (10 digits starting 6–9). The first sign-in creates the account.
With `OTP_MOCK_ECHO=true` (the default in `.env.example` for local/demo) the code is shown on the verify screen
under "Demo code" and also written to the API log. Seeded demo accounts come with `seeds/demo.py`.
