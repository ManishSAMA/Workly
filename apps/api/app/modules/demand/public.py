"""Public interface of the demand module: the ONLY names other modules may import (SAD §9.5).

Thin wrappers only: each function runs inside the caller's transaction.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import new_id


async def create_default_profile(
    session: AsyncSession,
    user_id: uuid.UUID,
    display_name: str,
    account_kind: str = "HOUSEHOLD",
    business_name: str | None = None,
) -> None:
    """Create the hirer profile when the DEMAND capability is added (API §10.7, API-D06).

    Runs inside the caller's transaction. Does nothing if the user already has one.
    """
    await session.execute(
        text(
            "INSERT INTO demand_profiles (id, user_id, display_name, account_kind, business_name) "
            "VALUES (:id, :uid, :name, :kind, :biz) ON CONFLICT (user_id) DO NOTHING"
        ),
        {"id": new_id(), "uid": user_id, "name": display_name, "kind": account_kind, "biz": business_name},
    )


async def has_profile(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """True when the user has a demand (hirer) profile."""
    row = await session.execute(text("SELECT 1 FROM demand_profiles WHERE user_id = :uid"), {"uid": user_id})
    return row.first() is not None


async def get_profile_id(session: AsyncSession, user_id: uuid.UUID) -> uuid.UUID | None:
    """The hirer (client) profile id of a user, or None."""
    row = await session.execute(text("SELECT id FROM demand_profiles WHERE user_id = :uid"), {"uid": user_id})
    return row.scalar()
