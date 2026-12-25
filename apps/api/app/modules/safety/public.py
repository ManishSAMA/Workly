"""Public interface of the safety module: the ONLY names other modules may import (SAD §9.5)."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.db.sql import fetch_one


async def is_blocked_between(session: AsyncSession, a: uuid.UUID, b: uuid.UUID) -> bool:
    """True when either person blocked the other. A block always works in both directions."""
    row = await fetch_one(
        session,
        "SELECT 1 FROM blocks WHERE (blocker_id = :a AND blocked_id = :b) OR (blocker_id = :b AND blocked_id = :a)",
        a=a,
        b=b,
    )
    return row is not None


def not_blocked_sql(other: str, me: str = ":u") -> str:
    """SQL condition for lists: hide rows of anyone on either side of a block with the caller.

    Both arguments are column names or parameter names written in our own code, never user input.
    """
    return (
        f"NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = {me} AND b.blocked_id = {other}) "  # noqa: S608
        f"OR (b.blocker_id = {other} AND b.blocked_id = {me}))"
    )
