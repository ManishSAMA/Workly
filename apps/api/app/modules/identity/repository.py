"""PostgreSQL queries for identity. Data access only; no business decisions.

Every function takes the caller's AsyncSession so it runs inside the use case's transaction.
"""

import uuid
from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import AdminRoleGrant, AuthSession, OtpChallenge, User, UserCapability

# ------------------------------------------------------------------ users


async def get_user(session: AsyncSession, user_id: uuid.UUID, *, for_update: bool = False) -> User | None:
    stmt = select(User).where(User.id == user_id)
    if for_update:
        stmt = stmt.with_for_update()
    result = (await session.execute(stmt)).scalar_one_or_none()
    return result  # type: ignore[no-any-return]


async def get_user_by_phone_hash(session: AsyncSession, phone_hash: bytes) -> User | None:
    stmt = select(User).where(User.phone_hash == phone_hash)
    result: User | None = (await session.execute(stmt)).scalar_one_or_none()
    return result


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    """The user with this (case-insensitive) email, or None."""
    stmt = select(User).where(func.lower(User.email) == email.lower())
    result: User | None = (await session.execute(stmt)).scalar_one_or_none()
    return result


async def capabilities_of(session: AsyncSession, user_id: uuid.UUID) -> list[str]:
    rows = await session.execute(
        select(UserCapability.capability).where(UserCapability.user_id == user_id).order_by(UserCapability.capability)
    )
    return list(rows.scalars())


async def is_admin(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """True when the user holds any active admin role grant."""
    row = await session.execute(
        select(AdminRoleGrant.id).where(AdminRoleGrant.user_id == user_id, AdminRoleGrant.revoked_at.is_(None)).limit(1)
    )
    return row.first() is not None


# ------------------------------------------------------------------ OTP challenges


async def get_challenge_for_update(session: AsyncSession, challenge_id: uuid.UUID) -> OtpChallenge | None:
    """Lock the challenge row so two verifies of the same code cannot both succeed."""
    stmt = select(OtpChallenge).where(OtpChallenge.id == challenge_id).with_for_update()
    result = (await session.execute(stmt)).scalar_one_or_none()
    return result  # type: ignore[no-any-return]


# ------------------------------------------------------------------ sessions


async def get_session(session: AsyncSession, session_id: uuid.UUID, *, for_update: bool = False) -> AuthSession | None:
    stmt = select(AuthSession).where(AuthSession.id == session_id)
    if for_update:
        stmt = stmt.with_for_update()
    result = (await session.execute(stmt)).scalar_one_or_none()
    return result  # type: ignore[no-any-return]


async def active_sessions(session: AsyncSession, user_id: uuid.UUID, now: datetime) -> list[AuthSession]:
    """Sessions not revoked and not past their absolute expiry, most recently used first."""
    rows = await session.execute(
        select(AuthSession)
        .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None), AuthSession.absolute_expiry > now)
        .order_by(AuthSession.last_used_at.desc())
    )
    return list(rows.scalars())


async def revoke_session(session: AsyncSession, session_id: uuid.UUID, reason: str, now: datetime) -> bool:
    """Revoke one session. Returns False if it was already revoked (or does not exist)."""
    result = await session.execute(
        update(AuthSession)
        .where(AuthSession.id == session_id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=now, revoked_reason=reason)
    )
    return bool(result.rowcount)
