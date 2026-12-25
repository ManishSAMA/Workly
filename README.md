# Workly

A hyperlocal marketplace that connects skilled and semi-skilled workers (plumbers, electricians,
carpenters …) with households and businesses nearby. People hiring see ranked, explained matches and can
hire in minutes. The web app works in English and Hindi, on phones, tablets and laptops, in light and dark.

**Stack:** FastAPI modular monolith (Python 3.12) · PostgreSQL 16 + PostGIS · MongoDB 8 ·
Next.js 15 (App Router) + Tailwind CSS + Motion · Flutter (Android) · Docker Compose · Caddy.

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
apps/mobile/  Two Flutter apps (workly_client to hire, workly_worker to work) and their shared workly_core
infra/        Caddyfile, database init scripts, MinIO init, ops scripts
docs/         Architecture documents, ADRs, guides, runbooks, OpenAPI export, report
scripts/      Developer helpers (OpenAPI export, type generation, scaffolders)
load/         k6 load tests
```

Where every file goes and why: [docs/architecture/Workly_Folder_Structure_v1.0.md](docs/architecture/Workly_Folder_Structure_v1.0.md).

## What the product does

| Area | Features |
|---|---|
| Account | Sign in with a phone code, worker and hirer roles on one account, signed-in devices, notification choices |
| Hiring | Post a job (now, scheduled, or a longer project), ranked matches with reasons, instant offers to the best five, applications, worker search |
| Working | Guided profile, availability, portfolio, work history, live offers with a countdown, job feed |
| The job itself | Start code or QR, live status, completion confirmed by both sides, cancellation with reasons, reviews both ways |
| Trust | Block and report people, report tracking, verification requests, review moderation |
| Privacy | Download my data, delete my account, consent to the terms |
| Admin | Users, jobs, reports, verification, reviews, roles, match settings, audit log, numbers and system health |

Not built, on purpose or not yet:

- **Voice profiles.** The API module is an empty skeleton.
- **Payments.** People pay each other directly; Workly only records that it happened (ADR-014).
- **Real identity checks.** Verification is a demo; badges in the app say "Demo verified".
- **Legal review.** The terms and policy pages need a lawyer before real people use them.
- **More than one API process.** Live updates are kept in memory, so the API runs with one worker.
- Some trade and area names, and the text of notifications, are in English only.

**Set it up with Supabase and SMS:** [docs/guides/mvp-setup-supabase-and-sms.md](docs/guides/mvp-setup-supabase-and-sms.md).

## Tests

```bash
make lint && make test-api && make test-web   # needs PostgreSQL and MongoDB: make infra
make e2e                                      # a hirer and a worker in a real browser
```

`make e2e` needs the API (with `OTP_MOCK_ECHO=true`), the worker (`python -m app.worker`) and the web app
running, and the demo people from `make seed`. Set `OTP_RESEND_COOLDOWN_SECONDS=1`, because the tests sign the
same people in again and again. The first time, run `npx playwright install chromium` in `apps/web`.

## Android apps

See [apps/mobile/workly_client/README.md](apps/mobile/workly_client/README.md). To get APKs from GitHub, open the
**Actions** tab, choose **android**, then **Run workflow**, and enter the API address.

## Documentation

Start at [docs/README.md](docs/README.md). Contributing rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## Demo accounts

Sign in with any valid Indian mobile number (10 digits starting 6–9). The first sign-in creates the account.
With `OTP_MOCK_ECHO=true` (the default in `.env.example` for local/demo) the code is shown on the verify screen
under "Demo code" and also written to the API log. `make seed` adds demo people, for example:

| Phone | Who |
|---|---|
| 9000000010 | Priya, who hires |
| 9000000001 | Rakesh, a worker |
| 9000000099 | The admin |

Turn `OTP_MOCK_ECHO` and `NEXT_PUBLIC_DEMO_MODE` off, and do not load the demo people, on a public server.
