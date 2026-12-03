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


# Bump when the Terms or Privacy notice text changes; users then see the consent screen again
# only if REQUIRED_CONSENTS checks the version (it does not in the MVP).
NOTICE_VERSION = "terms-2026-12"


async def has_consent(session: AsyncSession, user_id: uuid.UUID, purpose: str) -> bool:
    """True when the latest record for `purpose` is a GRANT."""
    row = await session.execute(
        text(
            "SELECT action FROM consent_records WHERE user_id = :uid AND purpose = :p ORDER BY created_at DESC LIMIT 1"
        ),
        {"uid": user_id, "p": purpose},
    )
    return row.scalar_one_or_none() == "GRANT"


async def record_consent(
    session: AsyncSession,
    user_id: uuid.UUID,
    purpose: str,
    action: str = "GRANT",
    notice_version: str = NOTICE_VERSION,
    context: str | None = None,
) -> None:
    """Append a consent decision (the table is a history; the latest row per purpose wins)."""
    from app.core.ids import new_id

    await session.execute(
        text(
            "INSERT INTO consent_records (id, user_id, purpose, notice_version, action, context) "
            "VALUES (:id, :uid, :p, :v, :a, :c)"
        ),
        {"id": new_id(), "uid": user_id, "p": purpose, "v": notice_version, "a": action, "c": context},
    )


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
