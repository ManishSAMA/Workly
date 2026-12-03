"""HTTP routes for demo verification (API §20, TRUST-002).

MVP flow: the user starts a check for IDENTITY, ADDRESS or SKILL with a short note; it waits as
PENDING until an admin with the verification reviewer role approves or rejects it
(/admin/verification). No document is uploaded or checked: every record is is_mock = true and
shown as "Demo verified". PHONE is verified for real by the OTP sign-in.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, ValidationFailed
from app.core.ids import new_id
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.identity.deps import Principal, current_principal
from app.modules.privacy import public as privacy

router = APIRouter(tags=["verification"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]

KINDS = ("PHONE", "IDENTITY", "ADDRESS", "SKILL")  # the ones the MVP shows; BACKGROUND is never offered
EVIDENCE = {"IDENTITY": "MOCK_AADHAAR", "ADDRESS": "MOCK_ADDRESS", "SKILL": "MOCK_ITI_CERT"}


class StartIn(StrictModel):
    """`consent` must be true: the user agrees this is a demo check (MOCK_VERIFICATION_DEMO)."""

    consent: bool
    note: str | None = Field(default=None, max_length=200)


@router.get("/me/verifications")
async def my_verifications(sm: SM, me: Caller) -> dict:
    """One entry per kind, NOT_STARTED when there is no record yet."""
    async with sm() as s:
        rows = await fetch_all(
            s,
            "SELECT id, kind, status, is_mock, decision_reason, decided_at, updated_at FROM verification_records "
            "WHERE subject_user_id = :u",
            u=me.user_id,
        )
    by_kind = {r["kind"]: r for r in rows}
    items = [by_kind.get(k, {"kind": k, "status": "NOT_STARTED", "is_mock": k != "PHONE"}) for k in KINDS]
    return {"items": items}


@router.post("/verification/{kind}/start", status_code=201)
async def start(kind: Literal["IDENTITY", "ADDRESS", "SKILL"], body: StartIn, sm: SM, me: Caller) -> dict:
    """Ask for a demo check. A REJECTED or EXPIRED one may be asked again; PENDING or VERIFIED gives 409."""
    if not body.consent:
        raise ValidationFailed("VALIDATION_FAILED", fields={"consent": "REQUIRED"})
    async with sm() as s, s.begin():
        current = await fetch_one(
            s,
            "SELECT id, status FROM verification_records WHERE subject_user_id = :u AND kind = :k FOR UPDATE",
            u=me.user_id,
            k=kind,
        )
        if current and current["status"] in ("PENDING", "VERIFIED"):
            raise Conflict(f"VERIFICATION_{current['status']}")
        if not await privacy.has_consent(s, me.user_id, "MOCK_VERIFICATION_DEMO"):
            await privacy.record_consent(s, me.user_id, "MOCK_VERIFICATION_DEMO", context="verification.start")
        record_id = current["id"] if current else new_id()
        await execute(
            s,
            "INSERT INTO verification_records (id, subject_user_id, kind, status, evidence_type, is_mock, decision_reason) "
            "VALUES (:id, :u, :k, 'PENDING', :e, true, :note) "
            "ON CONFLICT (subject_user_id, kind) DO UPDATE SET status = 'PENDING', reviewer_id = NULL, "
            "decision_reason = EXCLUDED.decision_reason, decided_at = NULL, version = verification_records.version + 1, "
            "updated_at = now()",
            id=record_id,
            u=me.user_id,
            k=kind,
            e=EVIDENCE[kind],
            note=body.note,  # shown to the reviewer until a decision replaces it
        )
    return {"id": record_id, "kind": kind, "status": "PENDING", "is_mock": True}
