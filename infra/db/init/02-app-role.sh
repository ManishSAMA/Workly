#!/usr/bin/env bash
# Purpose: create the least-privilege login role used by the api and worker (DB §12.1).
# Runs:    once, on an empty volume, from the postgis image's init hook.
# Needs:   DB_APP_PASSWORD (passed in by docker-compose.yml).
# Runbook: docs/runbooks/database-restore.md
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v app_password="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE workly_app LOGIN PASSWORD :'app_password';
GRANT CONNECT ON DATABASE workly TO workly_app;
GRANT USAGE ON SCHEMA public TO workly_app;
SQL
