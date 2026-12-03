"""Admin routes: /admin/verification, the demo verification queue (TRUST-002). Every decision needs
a reason, notifies the user and leaves one audit_logs row (ADM-010)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import Field

from app.core.errors import Conflict, NotFound
from app.core.schemas import StrictModel
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit
from app.modules.notifications import public as notify

router = APIRouter()
Reviewer = Annotated[Admin, Depends(require_roles("VERIFICATION_REVIEWER"))]


class DecisionIn(StrictModel):
    decision: Literal["VERIFIED", "REJECTED"]
    reason: str = Field(min_length=5, max_length=300)


@router.get("/verification")
async def queue(sm: SM, _: Reviewer, status: Literal["PENDING", "VERIFIED", "REJECTED"] = "PENDING") -> dict:
    """Oldest first, so nobody waits longest."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT v.id, v.subject_user_id, u.display_name, v.kind, v.status, v.evidence_type, v.is_mock, "
            "v.decision_reason AS note, v.created_at, v.updated_at, v.decided_at FROM verification_records v "
            "JOIN users u ON u.id = v.subject_user_id WHERE v.status = :st AND v.kind <> 'PHONE' "
            "ORDER BY v.updated_at LIMIT 100",
            st=status,
        )
    return {"items": items}


@router.post("/verification/{record_id}/decide")
async def decide(record_id: uuid.UUID, body: DecisionIn, sm: SM, admin: Reviewer) -> dict:
    async with sm() as s, s.begin():
        rec = await fetch_one(
            s, "SELECT subject_user_id, kind, status FROM verification_records WHERE id = :id FOR UPDATE", id=record_id
        )
        if rec is None or rec["kind"] == "PHONE":
            raise NotFound("NOT_FOUND")
        if rec["status"] != "PENDING":
            raise Conflict("NOT_PENDING")
        if rec["subject_user_id"] == admin.user_id:
            raise Conflict("CANNOT_DECIDE_OWN")
        await execute(
            s,
            "UPDATE verification_records SET status = :st, reviewer_id = :r, decision_reason = :why, decided_at = now(), "
            "version = version + 1, updated_at = now() WHERE id = :id",
            st=body.decision,
            r=admin.user_id,
            why=body.reason,
            id=record_id,
        )
        kind = rec["kind"].lower()
        await notify.notify(
            s,
            rec["subject_user_id"],
            "VERIFICATION_DECIDED",
            f"Your {kind} check is {'verified (demo)' if body.decision == 'VERIFIED' else 'not approved'}",
            body.reason,
            check=rec["kind"],
            status=body.decision,
        )
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action=f"verification.{body.decision.lower()}",
            target_type="USER",
            target_id=rec["subject_user_id"],
            reason=body.reason,
            kind=rec["kind"],
        )
    return {"id": record_id, "status": body.decision}
