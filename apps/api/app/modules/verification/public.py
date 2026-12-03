"""Public interface of the verification module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.11.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import new_id


async def record_phone_verified(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Record that `user_id` proved ownership of their phone by OTP (API §10.2 rule 4).

    Runs inside the caller's transaction. Safe to call twice: one PHONE record per user.
    The phone check is real (not mock), so `is_mock = false` (TRUST-002 allows this for PHONE).
    """
    await session.execute(
        text(
            "INSERT INTO verification_records "
            "(id, subject_user_id, kind, status, evidence_type, is_mock, decided_at) "
            "VALUES (:id, :uid, 'PHONE', 'VERIFIED', 'OTP', false, now()) "
            "ON CONFLICT (subject_user_id, kind) DO NOTHING"
        ),
        {"id": new_id(), "uid": user_id},
    )


async def get_badges(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.11 for its contract."""
    raise NotImplementedError("verification.get_badges")
