"""Apply MongoDB migrations in order, exactly once each (DB §13.2).

Each migration is a module in app/infra/mongo/migrations/ with:
    ID = "m0001_initial"
    async def up(db) -> None: ...
Applied migrations are recorded in the `_migrations` collection with a checksum
of their source, so editing an already-applied migration fails loudly instead of
silently diverging between environments.

Run:  python -m app.infra.mongo.migrate
(The one-shot `migrate` Compose service runs it right after `alembic upgrade head`.)
"""

import asyncio
import hashlib
import inspect
import time
from datetime import UTC, datetime

from app.core.config import settings
from app.infra.mongo.client import create_client
from app.infra.mongo.collections import MIGRATIONS_VALIDATOR
from app.infra.mongo.migrations import ALL_MIGRATIONS  # ordered list of modules


async def run() -> None:
    """Apply every pending migration; verify the checksum of every applied one."""
    client = create_client(settings.effective_mongo_migrate_uri)
    db = client[settings.mongo_db]
    try:
        if "_migrations" not in await db.list_collection_names():
            await db.create_collection("_migrations", validator=MIGRATIONS_VALIDATOR)
        for migration in ALL_MIGRATIONS:
            checksum = hashlib.sha256(inspect.getsource(migration).encode()).hexdigest()
            applied = await db["_migrations"].find_one({"_id": migration.ID})
            if applied:
                if applied["checksum"] != checksum:
                    raise RuntimeError(f"{migration.ID} was edited after it was applied; add a new migration instead")
                continue
            started = time.monotonic()
            await migration.up(db)  # each up() must be safe to re-run
            await db["_migrations"].insert_one(
                {
                    "_id": migration.ID,
                    "checksum": checksum,
                    "applied_at": datetime.now(UTC),
                    "duration_ms": int((time.monotonic() - started) * 1000),
                }
            )
            print(f"applied {migration.ID}")
        print("mongo migrations up to date")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(run())
