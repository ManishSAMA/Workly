#!/usr/bin/env bash
# Purpose: restore a backup made by backup.sh, PostgreSQL first, then MongoDB (DB §15.4).
# Usage:   infra/scripts/restore.sh <backup_dir>
# Runbook: docs/runbooks/database-restore.md
set -euo pipefail
in="${1:?usage: restore.sh <backup_dir>}"
docker compose exec -T db pg_restore -U workly_owner -d workly --clean --if-exists < "$in/postgres.dump"
docker compose exec -T mongo sh -c 'mongorestore --archive --drop -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' < "$in/mongo.archive"
echo "Restore finished"
