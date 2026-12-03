"""Public interface of the catalog module: the ONLY names other modules may import (SAD §9.5)."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.db.sql import fetch_one


async def get_trade(session: AsyncSession, code: str) -> dict | None:
    """The active trade with this code, or None."""
    return await fetch_one(session, "SELECT code, label_en, label_hi FROM trades WHERE code = :c AND is_active", c=code)


async def resolve_locality(session: AsyncSession, locality_id: uuid.UUID) -> dict | None:
    """The locality with its centroid as lat/lng, or None."""
    return await fetch_one(
        session,
        "SELECT id, name_en, name_hi, city, ST_Y(centroid::geometry) AS lat, ST_X(centroid::geometry) AS lng "
        "FROM localities WHERE id = :id AND is_active",
        id=locality_id,
    )
