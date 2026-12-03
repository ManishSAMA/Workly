"""Tiny helpers for hand-written SQL (the MVP modules use SQL text, not ORM classes).

    row = await fetch_one(session, "SELECT * FROM jobs WHERE id = :id", id=job_id)
    rows = await fetch_all(session, "SELECT ...", trade="plumber")

Always pass values as parameters, never with f-strings: that is what keeps the SQL injection-safe.
"""

from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def fetch_all(session: AsyncSession, sql: str, **params: Any) -> list[dict[str, Any]]:
    """Run a query and return every row as a dict."""
    return [dict(r) for r in (await session.execute(text(sql), params)).mappings()]


async def fetch_one(session: AsyncSession, sql: str, **params: Any) -> dict[str, Any] | None:
    """Run a query and return the first row as a dict, or None."""
    row = (await session.execute(text(sql), params)).mappings().first()
    return dict(row) if row else None


async def execute(session: AsyncSession, sql: str, **params: Any) -> int:
    """Run a statement and return the number of affected rows."""
    result = await session.execute(text(sql), params)
    return int(getattr(result, "rowcount", 0) or 0)
