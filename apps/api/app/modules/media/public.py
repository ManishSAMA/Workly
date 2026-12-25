"""Public interface of the media module: the ONLY names other modules may import (SAD §9.5)."""

import asyncio
import uuid

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ValidationFailed
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.infra.storage import get_media_store

log = structlog.get_logger("media")


async def signed_url(media_id: uuid.UUID, object_key: str | None = None, session: AsyncSession | None = None) -> str:
    """A 15-minute signed URL for one stored picture. Pass `object_key` when you have it already."""
    if object_key is None:
        assert session is not None, "pass object_key or session"
        row = await fetch_one(session, "SELECT object_key FROM media_objects WHERE id = :id", id=media_id)
        if row is None:
            return ""
        object_key = row["object_key"]
    return await asyncio.to_thread(get_media_store().presign_get, object_key)


async def signed_urls(session: AsyncSession, media_ids: list[uuid.UUID]) -> dict[uuid.UUID, str]:
    """Signed URLs for many pictures at once: {media_id: url}."""
    if not media_ids:
        return {}
    rows = await fetch_all(
        session, "SELECT id, object_key FROM media_objects WHERE id = ANY(:ids) AND state = 'READY'", ids=media_ids
    )
    urls = await asyncio.gather(*(signed_url(r["id"], r["object_key"]) for r in rows), return_exceptions=True)
    out: dict[uuid.UUID, str] = {}
    for r, u in zip(rows, urls, strict=True):
        if isinstance(u, BaseException):
            # One missing object (e.g. deleted from the bucket) must not break a whole list.
            log.warning("media_sign_failed", media_id=str(r["id"]), error=type(u).__name__)
            out[r["id"]] = ""
        else:
            out[r["id"]] = u
    return out


async def require_own_media(session: AsyncSession, media_id: uuid.UUID, owner_id: uuid.UUID, kind: str) -> None:
    """422 unless the picture exists, is READY, has this kind and was uploaded by `owner_id`."""
    row = await fetch_one(
        session,
        "SELECT 1 FROM media_objects WHERE id = :id AND owner_id = :o AND kind = :k AND state = 'READY'",
        id=media_id,
        o=owner_id,
        k=kind,
    )
    if row is None:
        raise ValidationFailed("VALIDATION_FAILED", fields={"media_id": "UNKNOWN_MEDIA"})


async def mark_owner_media_deleted(session: AsyncSession, owner_id: uuid.UUID) -> list[str]:
    """Mark every picture of a user as deleted and return the storage keys.

    The rows stay because finished jobs point at them; pass the keys to delete_objects() once the
    transaction has committed.
    """
    rows = await fetch_all(
        session,
        "UPDATE media_objects SET state = 'DELETED', deleted_at = now(), updated_at = now() "
        "WHERE owner_id = :o AND state <> 'DELETED' RETURNING object_key",
        o=owner_id,
    )
    return [r["object_key"] for r in rows]


async def delete_media(session: AsyncSession, media_id: uuid.UUID) -> list[str]:
    """Like mark_owner_media_deleted, for one picture."""
    rows = await fetch_all(
        session,
        "UPDATE media_objects SET state = 'DELETED', deleted_at = now(), updated_at = now() "
        "WHERE id = :id AND state <> 'DELETED' RETURNING object_key",
        id=media_id,
    )
    return [r["object_key"] for r in rows]


async def delete_objects(keys: list[str]) -> None:
    """Remove files from storage. A failure is logged with its key so it can be removed by hand."""
    store = get_media_store()
    for key in keys:
        try:
            await asyncio.to_thread(store.delete, key)
        except Exception as exc:  # noqa: BLE001 - each storage provider raises its own types
            log.error("media_delete_failed", object_key=key, error=type(exc).__name__)


async def link_to_worker_profile(session: AsyncSession, media_id: uuid.UUID, worker_profile_id: uuid.UUID) -> None:
    """Set the employee foreign key on a picture uploaded before the profile existed."""
    await execute(
        session, "UPDATE media_objects SET worker_profile_id = :w WHERE id = :id", w=worker_profile_id, id=media_id
    )


async def link_to_demand_profile(session: AsyncSession, media_id: uuid.UUID, demand_profile_id: uuid.UUID) -> None:
    """Set the client foreign key on a job picture."""
    await execute(
        session, "UPDATE media_objects SET demand_profile_id = :d WHERE id = :id", d=demand_profile_id, id=media_id
    )
