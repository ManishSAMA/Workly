# MVP setup: Supabase (database + pictures) and OTP by SMS

This guide runs the MVP on your laptop without Docker: the API and the web app run locally,
the database and the pictures live in Supabase, and sign-in codes go out as SMS through an
Android phone (or appear in the API log).

## 1. Supabase project

1. Make a project at <https://supabase.com/dashboard>.
2. **Database → Extensions**: nothing to do. The first migration runs
   `CREATE EXTENSION IF NOT EXISTS postgis, pg_trgm, btree_gist` itself.
3. Copy three values into the repository's `.env` file (git ignores it; never commit it):

```dotenv
# Connect button → "Session pooler". Add "+asyncpg" after "postgresql" and "?ssl=require" at the end.
DATABASE_URL=postgresql+asyncpg://postgres.<ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?ssl=require
DATABASE_MIGRATE_URL=<same value>
# Project Settings → API Keys
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role secret key: server only, never in the web app>
MEDIA_STORE=supabase
```

Use the **Session** pooler (port 5432), not the Transaction pooler (port 6543): the API uses
prepared statements, which the transaction pooler does not keep.

## 2. Create the schema, data and bucket

```powershell
cd apps/api
uv venv --python 3.12 .venv; uv pip install --python .venv -e ".[dev]"
.venv\Scripts\alembic upgrade head        # 0001 tables + 0002 notifications, picture FKs, row-level security
.venv\Scripts\python -m seeds catalog     # trades, skills, localities
.venv\Scripts\python -m seeds demo        # Table 5.1 plumbers + one hirer (not in production)
.venv\Scripts\python -m seeds storage     # private bucket "workly-media"
```

**Security note.** Supabase publishes every table in the `public` schema through its own REST
API for the `anon` and `authenticated` roles. Migration 0002 turns row-level security on for
every table, with no policies, and revokes those roles' grants, so the anon key sees nothing.
The FastAPI backend connects as the table owner and is not affected. **Any later migration that
creates a table must also run `ALTER TABLE <name> ENABLE ROW LEVEL SECURITY`.**

## 3. Sign-in codes (OTP)

FastAPI makes, hashes and checks every code itself (`app/modules/identity`). It only needs a
way to deliver the code:

| `OTP_PROVIDER` | Delivery | Use |
|---|---|---|
| `mock` (default) | Written to the API log; shown on the verify screen while `OTP_MOCK_ECHO=true` | Development |
| `android_gateway` | Real SMS from an Android phone running [SMS Gateway for Android](https://github.com/capcom6/android-sms-gateway) in **Local Server** mode | Demo |

For the phone gateway:

1. Install the app on the phone, open **Local Server**, start it, note the user name and password.
2. Reach the phone from the laptop: same Wi-Fi (use the phone's IP), or USB with
   `adb forward tcp:8080 tcp:8080` (then the URL is `http://127.0.0.1:8080`).
3. In `.env`:

```dotenv
OTP_PROVIDER=android_gateway
OTP_GATEWAY_URL=http://127.0.0.1:8080
OTP_GATEWAY_USER=<from the app>
OTP_GATEWAY_PASSWORD=<from the app>
```

The API sends `POST {OTP_GATEWAY_URL}/message` with HTTP Basic auth. If the phone cannot be
reached, the code is still written to the API log, so a demo never gets stuck. Production
refuses to start with `mock` or `android_gateway` (`app/core/config.py`).

## 4. Run

```powershell
cd apps/api;  .venv\Scripts\uvicorn app.main:app --reload       # http://localhost:8000/api/v1/docs
cd apps/web;  npm ci; npm run dev                               # http://localhost:3000
```

## 5. Demo walkthrough

1. Sign in as the hirer **+91 90000 00010** (Priya). Post an instant plumber job in
   *Sector 14, Gurugram* for ₹800/day. The radar shows the offers to the top 5 workers.
2. In a private window, sign in as **+91 90000 00001** (Rakesh). The offer is on the home
   screen; tap **Accept**. Priya's screen shows him under **Hired**.
3. Rakesh: open **My work → Start work → Mark as done**. Both sides rate each other.
4. Priya's job page shows the ranked list with the score bar and reasons (report Table 5.1 order:
   Rakesh > Suresh > Amit > Vikas).

## 6. Tests

```powershell
cd apps/api; .venv\Scripts\python -m pytest -q
```

Pure tests (scoring, reputation, module boundaries) always run. Database tests
(`tests/api/*`) run when `DATABASE_URL` is reachable; they create users with random phone
numbers and pause the workers they create, so they are safe to run against the demo database.
