"""Create every collection with its validator and indexes (DB §6).

Safe to re-run: existing collections get their validator re-applied with collMod,
and create_indexes is a no-op for indexes that already exist with the same options."""

from app.infra.mongo.collections import COLLECTIONS

ID = "m0001_initial"


async def up(db) -> None:
    existing = set(await db.list_collection_names())
    for name, (schema, indexes) in COLLECTIONS.items():
        if name in existing:
            await db.command("collMod", name, validator=schema, validationLevel="strict", validationAction="error")
        else:
            await db.create_collection(name, validator=schema, validationLevel="strict", validationAction="error")
        if indexes:
            await db[name].create_indexes(indexes)
