#!/usr/bin/env bash
# Purpose: regenerate the frontend's API types from docs/api/openapi.json (FS-D06).
# Usage:   scripts/gen_api_types.sh   (run `make openapi` first)
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
npx openapi-typescript ../../docs/api/openapi.json -o src/lib/api/schema.d.ts
