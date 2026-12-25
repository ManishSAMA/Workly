"""Public interface of the identity module: the ONLY names other modules may import (SAD §9.5).

Routers also import `Principal` and the auth dependencies from identity/deps.py.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.db.sql import execute
from app.modules.identity.session_guard import ensure_live, forget

__all__ = ["ensure_live", "forget", "revoke_all_sessions"]


async def revoke_all_sessions(session: AsyncSession, user_id: uuid.UUID, reason: str) -> int:
    """Sign a user out everywhere, inside the caller's transaction. Returns how many sessions ended.

    `reason` is one of the auth_sessions.revoked_reason values. Call forget(user_id) after the commit
    so this process stops trusting the old tokens immediately.
    """
    return await execute(
        session,
        "UPDATE auth_sessions SET revoked_at = now(), revoked_reason = :r WHERE user_id = :u AND revoked_at IS NULL",
        u=user_id,
        r=reason,
    )
