#!/usr/bin/env bash
# Purpose: wait until host:port accepts TCP connections (used in CI and scripts).
# Usage:   infra/scripts/wait_for.sh localhost:5432 [timeout_seconds]
set -euo pipefail
target="$1"; timeout="${2:-60}"
host="${target%:*}"; port="${target##*:}"
for _ in $(seq "$timeout"); do
  if (echo > "/dev/tcp/$host/$port") >/dev/null 2>&1; then echo "$target is up"; exit 0; fi
  sleep 1
done
echo "timed out waiting for $target" >&2; exit 1
