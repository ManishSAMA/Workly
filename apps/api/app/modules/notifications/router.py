"""HTTP routes for in-app notifications (API §22.1–22.4)."""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.identity.deps import Principal, current_principal
from app.modules.notifications.domain import OPTIONAL_GROUPS

router = APIRouter(prefix="/notifications", tags=["notifications"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]


class PreferencesIn(StrictModel):
    groups: dict[Literal["APPLICATIONS", "REVIEWS", "JOB_CLOSING"], bool]


@router.get("")
async def list_notifications(
    sm: SM,
    me: Caller,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
    before: Annotated[datetime | None, Query()] = None,
) -> dict:
    """The caller's newest notifications. For the next page pass the last item's created_at as `before`."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT id, kind, title, body, data, read_at, created_at FROM notifications "
            "WHERE user_id = :u AND (CAST(:before AS timestamptz) IS NULL OR created_at < :before) "
            "ORDER BY created_at DESC LIMIT :n",
            u=me.user_id,
            before=before,
            n=limit + 1,
        )
    return {"items": items[:limit], "has_more": len(items) > limit}


@router.get("/preferences")
async def get_preferences(sm: SM, me: Caller) -> dict:
    """The optional groups and whether each one is on. Everything else is always sent."""
    async with sm() as s:
        row = await fetch_one(s, "SELECT muted_groups FROM notification_preferences WHERE user_id = :u", u=me.user_id)
    muted = set(row["muted_groups"]) if row else set()
    return {"groups": {group: group not in muted for group in OPTIONAL_GROUPS}}


@router.put("/preferences")
async def put_preferences(body: PreferencesIn, sm: SM, me: Caller) -> dict:
    """Switch optional groups on or off. Groups left out of the request keep their setting."""
    current = (await get_preferences(sm, me))["groups"] | body.groups
    async with sm() as s, s.begin():
        await execute(
            s,
            "INSERT INTO notification_preferences (user_id, muted_groups) VALUES (:u, :m) "
            "ON CONFLICT (user_id) DO UPDATE SET muted_groups = EXCLUDED.muted_groups, updated_at = now()",
            u=me.user_id,
            m=[g for g, on in current.items() if not on],
        )
    return {"groups": current}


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
