#!/bin/sh
# Purpose: create the private workly-media bucket and the app's service account (SAD §18.5).
# Runs:    as the one-shot minio-init Compose service. Safe to re-run.
# Needs:   MINIO_ROOT_USER, MINIO_ROOT_PASSWORD, MEDIA_S3_BUCKET, MEDIA_S3_ACCESS_KEY, MEDIA_S3_SECRET_KEY
# Runbook: docs/runbooks/demo-reset-and-rehearsal.md
# (POSIX sh, not bash: the minio/mc image has no bash.)
set -eu

# MinIO may take a moment to accept connections.
until mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; do
  echo "waiting for minio..."; sleep 1
done

mc mb --ignore-existing "local/${MEDIA_S3_BUCKET}"
mc anonymous set none "local/${MEDIA_S3_BUCKET}"          # never public; the API hands out presigned URLs

# The API uses its own user, not the root account.
mc admin user add local "$MEDIA_S3_ACCESS_KEY" "$MEDIA_S3_SECRET_KEY" || true
mc admin policy attach local readwrite --user "$MEDIA_S3_ACCESS_KEY" || true
echo "minio ready: bucket ${MEDIA_S3_BUCKET}"
