"""Public interface of the audit module: the ONLY names other modules may import (SAD §9.5).

Every admin write calls record() inside the same transaction as the change, so the change and
its audit row commit or roll back together.
"""

import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import new_id
from app.infra.db.sql import execute


async def record(
    s: AsyncSession,
    *,
    actor_id: uuid.UUID | None,
    action: str,
    target_type: str,
    target_id: uuid.UUID | None,
    reason: str | None = None,
    actor_role: str | None = None,
    **metadata: object,
) -> None:
    """Append one audit_logs row. `metadata` must hold safe fields only (no phone numbers, no codes)."""
    await execute(
        s,
        "INSERT INTO audit_logs (id, actor_id, actor_role, action, target_type, target_id, reason, metadata, "
        "correlation_id) VALUES (:id, :a, :ar, :act, :tt, :tid, :r, CAST(:m AS jsonb), :c)",
        id=new_id(),
        a=actor_id,
        ar=actor_role,
        act=action,
        tt=target_type,
        tid=target_id,
        r=reason,
        m=json.dumps(metadata, default=str),
        c=uuid.uuid4().hex,
    )
