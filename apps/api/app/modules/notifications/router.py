"""HTTP routes for in-app notifications (API §22.1–22.4)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.identity.deps import Principal, current_principal

router = APIRouter(prefix="/notifications", tags=["notifications"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]


@router.get("")
async def list_notifications(sm: SM, me: Caller, limit: Annotated[int, Query(ge=1, le=100)] = 30) -> dict:
    """The caller's newest notifications."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT id, kind, title, body, data, read_at, created_at FROM notifications "
            "WHERE user_id = :u ORDER BY created_at DESC LIMIT :n",
            u=me.user_id,
            n=limit,
        )
    return {"items": items}


@router.get("/unread-count")
async def unread_count(sm: SM, me: Caller) -> dict:
    async with sm() as s:
        row = await fetch_one(
            s, "SELECT count(*) AS n FROM notifications WHERE user_id = :u AND read_at IS NULL", u=me.user_id
        )
    return {"count": row["n"] if row else 0}


@router.post("/{notification_id}/read", status_code=204)
async def mark_read(notification_id: uuid.UUID, sm: SM, me: Caller) -> Response:
    async with sm() as s, s.begin():
        await execute(
            s,
            "UPDATE notifications SET read_at = now() WHERE id = :id AND user_id = :u AND read_at IS NULL",
            id=notification_id,
            u=me.user_id,
        )
    return Response(status_code=204)


@router.post("/read-all", status_code=204)
async def mark_all_read(sm: SM, me: Caller) -> Response:
    async with sm() as s, s.begin():
        await execute(
            s, "UPDATE notifications SET read_at = now() WHERE user_id = :u AND read_at IS NULL", u=me.user_id
        )
    return Response(status_code=204)
