# infra/

Deployment and operations files. Nothing in here is imported by application code.
(Not to be confused with `apps/api/app/infra/`, the backend's adapter package — FS-D11.)

| File | Used by (Compose service) | Purpose |
|---|---|---|
| `Caddyfile` | `caddy` | Same-origin routing: `/api/*` → api, `/media/*` → MinIO, everything else → web (SAD §23.9) |
| `db/init/01-init.sql` | `db` (first start only) | Creates the `postgis`, `pg_trgm`, `btree_gist` extensions |
| `db/init/02-app-role.sh` | `db` (first start only) | Creates the `workly_app` login role from `DB_APP_PASSWORD` (a `.sh` because SQL files cannot read env vars) |
| `mongo/init-users.js` | `mongo` (first start only) | Creates the `worklyApp` role and the app / migrate / readonly users (DB §12.2) |
| `minio/init.sh` | `minio-init` | Creates the private `workly-media` bucket and the app's service account |
| `scripts/wait_for.sh` | CI, scripts | Waits until a `host:port` accepts connections |
| `scripts/demo_reset.sh` | operators | Drops and reseeds demo data (SAD §22.11) |
| `scripts/backup.sh`, `restore.sh` | operators | Backup and restore placeholders (DB §15.4) |

Init scripts only run on an **empty** data volume. To re-run them: `docker compose down -v` (this deletes local data).
