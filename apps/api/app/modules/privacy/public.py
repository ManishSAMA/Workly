"""Public interface of the privacy module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.14.
"""

import uuid
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

# Consents every account must hold before using the product (SAD §20.9). The others are
# asked for in context (e.g. VOICE_PROCESSING before the first recording).
REQUIRED_CONSENTS = ("TERMS_PRIVACY",)


async def pending_consents(session: AsyncSession, user_id: uuid.UUID) -> list[str]:
    """Required consents whose latest record is not a GRANT, in REQUIRED_CONSENTS order."""
    rows = await session.execute(
        text(
            "SELECT DISTINCT ON (purpose) purpose, action FROM consent_records "
            "WHERE user_id = :uid AND purpose = ANY(:purposes) "
            "ORDER BY purpose, created_at DESC"
        ),
        {"uid": user_id, "purposes": list(REQUIRED_CONSENTS)},
    )
    granted = {purpose for purpose, action in rows if action == "GRANT"}
    return [p for p in REQUIRED_CONSENTS if p not in granted]


async def has_consent(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.14 for its contract."""
    raise NotImplementedError("privacy.has_consent")


async def record_consent(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.14 for its contract."""
    raise NotImplementedError("privacy.record_consent")


async def deletion_scheduled_for(session: AsyncSession, user_id: uuid.UUID) -> datetime | None:
    """When an open account-deletion request will run (end of the grace period), else None."""
    row = await session.execute(
        text(
            "SELECT scheduled_for FROM privacy_requests WHERE user_id = :uid AND kind = 'DELETION' "
            "AND status IN ('SUBMITTED','VERIFIED','IN_PROGRESS')"
        ),
        {"uid": user_id},
    )
    value: datetime | None = row.scalar_one_or_none()
    return value
