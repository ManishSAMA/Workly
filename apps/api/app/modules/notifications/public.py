"""Public interface of the notifications module: the ONLY names other modules may import (SAD §9.5).

MVP: in-app notifications stored in PostgreSQL (migration 0002). No SMS or push yet; the
web app polls GET /notifications/unread-count.
"""

import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import new_id
from app.infra.db.sql import execute, fetch_one
from app.modules.notifications.domain import group_of


async def notify(
    session: AsyncSession, user_id: uuid.UUID, kind: str, title: str, body: str | None = None, **data: object
) -> None:
    """Queue one in-app notification inside the caller's transaction (it appears only on commit).

    Optional kinds (domain.OPTIONAL_GROUPS) are skipped when the user switched their group off.
    """
    group = group_of(kind)
    if group and await fetch_one(
        session,
        "SELECT 1 FROM notification_preferences WHERE user_id = :u AND :g = ANY(muted_groups)",
        u=user_id,
        g=group,
    ):
        return
    await execute(
        session,
        "INSERT INTO notifications (id, user_id, kind, title, body, data) "
        "VALUES (:id, :u, :k, :t, :b, CAST(:d AS jsonb))",
        id=new_id(),
        u=user_id,
        k=kind,
        t=title[:140],
        b=body[:500] if body else None,
        d=json.dumps({k: str(v) for k, v in data.items()}),
    )
