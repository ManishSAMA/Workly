#!/usr/bin/env bash
# Purpose: build a Postman collection from docs/api/openapi.json (Report Table 2.2).
# Usage:   scripts/gen_postman.sh
set -euo pipefail
cd "$(dirname "$0")/.."
npx --yes openapi-to-postmanv2 -s docs/api/openapi.json -o docs/api/workly.postman_collection.json -p
