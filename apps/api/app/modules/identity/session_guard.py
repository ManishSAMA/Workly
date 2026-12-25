"""Is this signed-in session still allowed? Checked on every authenticated request (API §4.7).

An access token stays cryptographically valid for 15 minutes, so on its own it cannot tell that
the session was signed out or the account suspended a minute ago. This asks the database, and
remembers a "yes" for a few seconds so that a page making ten calls costs one lookup, not ten.
A "no" is never remembered: a reinstated user gets back in at once.

The memory is per process. `forget()` clears it in this process; any other API process notices
within TTL_SECONDS.
"""

import time
import uuid

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import AuthRequired, Forbidden
from app.infra.db.sql import fetch_one

TTL_SECONDS = 20.0
MAX_ENTRIES = 10_000

# (user id, session id) -> monotonic time until which the last "yes" is trusted.
_allowed_until: dict[tuple[uuid.UUID, uuid.UUID], float] = {}


async def ensure_live(sm: async_sessionmaker[AsyncSession], user_id: uuid.UUID, session_id: uuid.UUID) -> None:
    """Return quietly when the session may be used.

    Raises:
        AuthRequired(SESSION_REVOKED): signed out, revoked, or the account was deleted.
        Forbidden(ACCOUNT_SUSPENDED): the account is suspended.
    """
    key = (user_id, session_id)
    now = time.monotonic()
    if _allowed_until.get(key, 0.0) > now:
        return
    _allowed_until.pop(key, None)
    async with sm() as s:
        row = await fetch_one(
            s,
            "SELECT u.status, a.revoked_at FROM auth_sessions a JOIN users u ON u.id = a.user_id "
            "WHERE a.id = :sid AND a.user_id = :uid",
            sid=session_id,
            uid=user_id,
        )
    if row is None or row["revoked_at"] is not None or row["status"] == "DELETED":
        raise AuthRequired("SESSION_REVOKED")
    if row["status"] == "SUSPENDED":
        raise Forbidden("ACCOUNT_SUSPENDED")
    if len(_allowed_until) >= MAX_ENTRIES:
        _allowed_until.clear()
    _allowed_until[key] = now + TTL_SECONDS


def forget(user_id: uuid.UUID) -> None:
    """Drop what is remembered about a user. Call after revoking sessions or changing the status."""
    for key in [k for k in _allowed_until if k[0] == user_id]:
        del _allowed_until[key]
