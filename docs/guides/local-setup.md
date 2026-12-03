# Local setup

## Prerequisites

| Tool | Version |
|---|---|
| Docker + Docker Compose | Docker 24+, Compose v2 |
| Python | 3.12 |
| Node.js | 22 LTS |

## Option A: everything in Docker (closest to the demo)

```bash
cp .env.example .env
docker compose up --build
```
Open https://workly.localhost (accept the local certificate once). API docs: https://workly.localhost/api/v1/docs.

## Option B: hot reload on your machine (day-to-day development)

```bash
cp .env.example .env
cp docker-compose.override.example.yml docker-compose.override.yml   # exposes MongoDB + MinIO ports
docker compose up -d db mongo minio minio-init                         # data services only

# Backend (terminal 1)
cd apps/api
python3.12 -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head && python -m app.infra.mongo.migrate && python -m seeds catalog
uvicorn app.main:app --reload                               # http://localhost:8000/api/v1/docs

# Frontend (terminal 2)
cd apps/web
npm install
npm run dev                                                 # http://localhost:3000
```
The Next.js dev server forwards `/api/*` to `API_PROXY_TARGET` (default in `.env.example`: `http://localhost:8000`).
If you run `npm run dev` without the root `.env`, create `apps/web/.env.local` with `API_PROXY_TARGET=http://localhost:8000`.

## Check it works

```bash
curl http://localhost:8000/api/v1/health/ready
# {"status":"ok","checks":{"postgres":"ok","migrations":"ok","mongo":"ok"}}
```
`"degraded"` means MongoDB is not reachable; `503` means PostgreSQL is down or migrations are behind.

## Common problems

| Problem | Fix |
|---|---|
| `password authentication failed for user "workly_app"` | The database volume was created with other passwords. `docker compose down -v` (deletes local data) and start again. |
| `/health/ready` says `"migrations": "behind"` | Run `alembic upgrade head`. |
| Mongo `Authentication failed` | Same as the first row: init scripts run only on an empty volume. |
| Port 5432 already in use | Stop your local PostgreSQL, or change the port mapping in `docker-compose.override.yml`. |
