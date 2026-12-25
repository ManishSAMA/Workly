"""Public interface of the workers module: the ONLY names other modules may import (SAD §9.5).

Thin wrappers only: each function runs inside the caller's transaction.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def has_worker_profile(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """True when the user has created a worker profile (any publication state)."""
    row = await session.execute(text("SELECT 1 FROM worker_profiles WHERE user_id = :uid"), {"uid": user_id})
    return row.first() is not None
