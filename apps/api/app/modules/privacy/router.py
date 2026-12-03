"""HTTP routes for privacy (API §23). MVP: consent records only.

The web app asks for TERMS_PRIVACY right after sign-in when /me lists it in pending_consents,
and for MOCK_VERIFICATION_DEMO before a demo verification starts. Withdrawals are recorded the
same way (action WITHDRAW); the latest row per purpose wins.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import ValidationFailed
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import fetch_all
from app.modules.identity.deps import Principal, current_principal
from app.modules.privacy import public as privacy

router = APIRouter(tags=["privacy"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]

Purpose = Literal[
    "TERMS_PRIVACY",
    "PROFILE_PUBLICATION",
    "LOCATION_MATCHING",
    "CONTACT_REVEAL",
    "OPTIONAL_NOTIFICATIONS",
    "MOCK_VERIFICATION_DEMO",
]


class ConsentIn(StrictModel):
    purpose: Purpose
    action: Literal["GRANT", "WITHDRAW"] = "GRANT"
    notice_version: str = Field(default=privacy.NOTICE_VERSION, min_length=1, max_length=40)
    context: str | None = Field(default=None, max_length=80)


@router.get("/privacy/consents")
async def my_consents(sm: SM, me: Caller) -> dict:
    """The latest decision per purpose, and which required consents are still missing."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT DISTINCT ON (purpose) purpose, action, notice_version, created_at FROM consent_records "
            "WHERE user_id = :u ORDER BY purpose, created_at DESC",
            u=me.user_id,
        )
        pending = await privacy.pending_consents(s, me.user_id)
    return {"items": items, "pending": pending}


@router.post("/privacy/consents", status_code=201)
async def give_consent(body: ConsentIn, sm: SM, me: Caller) -> dict:
    """Record a GRANT or WITHDRAW. TERMS_PRIVACY cannot be withdrawn here (that is account deletion)."""
    async with sm() as s, s.begin():
        if body.purpose == "TERMS_PRIVACY" and body.action == "WITHDRAW":
            raise ValidationFailed("VALIDATION_FAILED", fields={"action": "DELETE_ACCOUNT_INSTEAD"})
        await privacy.record_consent(s, me.user_id, body.purpose, body.action, body.notice_version, body.context)
        pending = await privacy.pending_consents(s, me.user_id)
    return {"purpose": body.purpose, "action": body.action, "pending": pending}
