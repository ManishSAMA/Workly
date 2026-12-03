# Writing migrations

## PostgreSQL (Alembic)

```bash
cd apps/api
# 1. change or add the SQLAlchemy model
# 2. generate, numbered:
alembic revision --autogenerate --rev-id 0002 -m "add job media alt text"
# 3. read the generated file; fill in the docstring (what, why, expand/contract)
alembic upgrade head
```
- One change per migration. Never edit a migration that has been applied anywhere.
- Removing or renaming a column takes two releases: expand (add new, write both) → contract (drop old) (DB §13.1).
- Data backfills are background jobs, not migrations.

`0001_initial` is special: it runs `migrations/sql/0001_initial.sql`, the DDL copied verbatim from DB §5.

## MongoDB (in-repo runner)

1. Create `app/infra/mongo/migrations/m0002_short_description.py` with `ID = "m0002_short_description"` and
   `async def up(db)`. It must be safe to run twice.
2. Append it to `ALL_MIGRATIONS` in `migrations/__init__.py`.
3. `python -m app.infra.mongo.migrate`.

The runner stores a checksum of each applied migration and refuses to continue if one was edited later.
