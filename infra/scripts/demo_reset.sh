#!/usr/bin/env bash
# Purpose: drop and reseed demo data in both databases (SAD §22.11).
# Usage:   infra/scripts/demo_reset.sh          (refuses to run when ENV=production)
# Needs:   the stack running (docker compose up)
# Runbook: docs/runbooks/demo-reset-and-rehearsal.md
set -euo pipefail
if [ "${ENV:-local}" = "production" ]; then echo "refusing to reset demo data in production" >&2; exit 1; fi
docker compose exec api python -m seeds all
