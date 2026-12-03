#!/usr/bin/env bash
# Purpose: back up PostgreSQL, MongoDB and MinIO (DB §15.4).
# Usage:   infra/scripts/backup.sh <output_dir>
# Runbook: docs/runbooks/database-restore.md
set -euo pipefail
out="${1:?usage: backup.sh <output_dir>}"; mkdir -p "$out"
docker compose exec -T db pg_dump -U workly_owner -Fc workly > "$out/postgres.dump"
docker compose exec -T mongo sh -c 'mongodump --archive -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db workly' > "$out/mongo.archive"
echo "Backup written to $out (MinIO mirror: see runbook)"
