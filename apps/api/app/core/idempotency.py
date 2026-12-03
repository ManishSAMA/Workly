"""Idempotency-Key handling for retry-sensitive commands (API §3.7, SAD §14.5).

Router:
    idem: Annotated[IdempotencyContext, Depends(idempotent("capabilities.add"))]
Service (inside the use case's transaction):
    replay = await claim(session, user_id, idem, request_hash(...))
    if replay: return replay                 # same key + same request: stored answer, no work
    ... do the work ...
    await store(session, user_id, idem, status, body)   # commits together with the work

Because the record is written in the business transaction, a crash before commit leaves
no record and the retry runs normally.
"""

import hashlib
import json
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Header
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import Conflict, MalformedRequest
from app.core.models import IdempotencyRecord

RECORD_TTL = timedelta(hours=24)


@dataclass(frozen=True)
class IdempotencyContext:
    """What the service needs to record or replay a command."""

    operation: str
    key: str


@dataclass(frozen=True)
class StoredResponse:
    """A response replayed from an earlier request with the same key."""

    status: int
    body: Any


def idempotent(operation: str) -> Callable[..., object]:
    """Return a dependency that requires an Idempotency-Key header (8–64 characters)."""

    async def dependency(
        idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ) -> IdempotencyContext:
        if idempotency_key is None:
            raise MalformedRequest("IDEMPOTENCY_KEY_REQUIRED", fields={"Idempotency-Key": "REQUIRED"})
        if not 8 <= len(idempotency_key) <= 64:
            raise MalformedRequest("IDEMPOTENCY_KEY_INVALID", fields={"Idempotency-Key": "INVALID_FORMAT"})
        return IdempotencyContext(operation=operation, key=idempotency_key)

    return dependency


def request_hash(*parts: Any) -> bytes:
    """SHA-256 of the operation's inputs in canonical JSON (sorted keys)."""
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).digest()


async def claim(
    session: AsyncSession, user_id: uuid.UUID, ctx: IdempotencyContext, req_hash: bytes
) -> StoredResponse | None:
    """Reserve the key, or return the stored response of an earlier identical request.

    Raises:
        Conflict(IDEMPOTENCY_KEY_REUSED): same key, different operation or body.
        Conflict(IDEMPOTENCY_IN_PROGRESS): an identical request is still running.
    """
    record = (
        await session.execute(
            select(IdempotencyRecord)
            .where(IdempotencyRecord.user_id == user_id, IdempotencyRecord.key == ctx.key)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if record is None:
        session.add(
            IdempotencyRecord(
                user_id=user_id,
                key=ctx.key,
                operation=ctx.operation,
                request_hash=req_hash,
                expires_at=datetime.now(UTC) + RECORD_TTL,
            )
        )
        await session.flush()
        return None
    if record.operation != ctx.operation or record.request_hash != req_hash:
        raise Conflict("IDEMPOTENCY_KEY_REUSED")
    if record.response_status is None:
        raise Conflict("IDEMPOTENCY_IN_PROGRESS", headers={"Retry-After": "1"})
    return StoredResponse(record.response_status, record.response_body)


async def store(session: AsyncSession, user_id: uuid.UUID, ctx: IdempotencyContext, status: int, body: Any) -> None:
    """Save the response on the reserved record (same transaction as the business change)."""
    record = await session.get(IdempotencyRecord, (user_id, ctx.key))
    if record is not None:
        record.response_status = status
        record.response_body = body
