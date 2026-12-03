"""Public interface of the workers module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.4.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def has_worker_profile(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """True when the user has created a worker profile (any publication state)."""
    row = await session.execute(text("SELECT 1 FROM worker_profiles WHERE user_id = :uid"), {"uid": user_id})
    return row.first() is not None


async def get_public_profile(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.4 for its contract."""
    raise NotImplementedError("workers.get_public_profile")


async def get_matching_projection(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.4 for its contract."""
    raise NotImplementedError("workers.get_matching_projection")


async def record_completed_assignment(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.4 for its contract."""
    raise NotImplementedError("workers.record_completed_assignment")


async def recompute_work_history(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.4 for its contract."""
    raise NotImplementedError("workers.recompute_work_history")


async def apply_voice_suggestions(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.4 for its contract."""
    raise NotImplementedError("workers.apply_voice_suggestions")
