"""HTTP routes for hiring (API §18 MVP subset, plus GET /jobs/{id}/dispatch and /applications)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.ratelimit import enforce
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.modules.hiring import service, worker_side
from app.modules.identity.deps import Principal, current_principal, require_capability
from app.modules.identity.domain import Capability

router = APIRouter(tags=["hiring"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Hirer = Annotated[Principal, Depends(require_capability(Capability.DEMAND))]
Worker = Annotated[Principal, Depends(require_capability(Capability.WORKER))]
Caller = Annotated[Principal, Depends(current_principal)]

CancelReason = Literal[
    "SCHEDULE_CONFLICT",
    "FOUND_OTHER_WORK",
    "FOUND_OTHER_WORKER",
    "JOB_NO_LONGER_NEEDED",
    "TERMS_CHANGED",
    "SAFETY_CONCERN",
    "OTHER",
]


class StartIn(StrictModel):
    """Start handshake: the worker submits the client's 6-digit code or the QR token."""

    start_code: str | None = Field(default=None, pattern=r"^[0-9]{6}$")
    qr_token: str | None = Field(default=None, max_length=100)


class CompletionIn(StrictModel):
    """Worker-side completion: after photo + note + offline-payment confirmation."""

    after_photo_media_id: uuid.UUID
    completion_note: str = Field(min_length=1, max_length=500)
    payment_received_confirmed: bool = False


# ---- instant dispatch and offers
@router.get("/jobs/{job_id}/dispatch")
async def dispatch(job_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    """Live state of an instant job: who was offered, who accepted, fallback to the ranked list."""
    return await service.dispatch_status(sm, me.user_id, job_id)


@router.post("/positions/{position_id}/offers", status_code=201)
async def send_offer(
    position_id: uuid.UUID, sm: SM, me: Hirer, worker_user_id: Annotated[uuid.UUID, Body(embed=True)]
) -> dict:
    """Offer the position to a worker the hirer picked from the ranked list."""
    await enforce(sm, "offer_create", str(me.user_id))
    return await service.send_offer(sm, me.user_id, position_id, worker_user_id)


@router.get("/offers")
async def my_offers(sm: SM, me: Worker) -> dict:
    return {"items": await service.list_my_offers(sm, me.user_id)}


@router.get("/offers/{offer_id}")
async def my_offer(offer_id: uuid.UUID, sm: SM, me: Worker) -> dict:
    """One offer with the full job terms, so the worker can decide."""
    return await worker_side.get_offer(sm, me.user_id, offer_id)


@router.post("/offers/{offer_id}/accept")
async def accept(offer_id: uuid.UUID, sm: SM, me: Worker) -> dict:
    """First worker to accept is hired; 409 POSITION_ALREADY_FILLED for the others."""
    return await service.respond_to_offer(sm, me.user_id, offer_id, accept=True)


@router.post("/offers/{offer_id}/decline")
async def decline(offer_id: uuid.UUID, sm: SM, me: Worker) -> dict:
    return await service.respond_to_offer(sm, me.user_id, offer_id, accept=False)


# ---- applications
@router.post("/positions/{position_id}/applications", status_code=201)
async def apply(
    position_id: uuid.UUID,
    sm: SM,
    me: Worker,
    message: Annotated[str | None, Body(embed=True, max_length=300)] = None,
) -> dict:
    await enforce(sm, "application_create", str(me.user_id))
    return await service.apply(sm, me.user_id, position_id, message)


@router.get("/jobs/{job_id}/applications")
async def applications(job_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    return {"items": await service.list_applications(sm, me.user_id, job_id)}


@router.get("/applications")
async def my_applications(sm: SM, me: Worker) -> dict:
    """The worker's own applications and what became of them."""
    return {"items": await worker_side.list_my_applications(sm, me.user_id)}


@router.post("/applications/{application_id}/withdraw")
async def withdraw(application_id: uuid.UUID, sm: SM, me: Worker) -> dict:
    return await worker_side.withdraw_application(sm, me.user_id, application_id)


@router.post("/applications/{application_id}/reject")
async def reject(application_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    return await worker_side.reject_application(sm, me.user_id, application_id)


@router.post("/applications/{application_id}/select")
async def select(application_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    return await service.select_application(sm, me.user_id, application_id)


# ---- assignments
@router.get("/assignments")
async def assignments(sm: SM, me: Caller) -> dict:
    return {"items": await service.list_assignments(sm, me.user_id)}


@router.get("/assignments/{assignment_id}")
async def assignment(assignment_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    return await service.get_assignment(sm, me.user_id, assignment_id)


@router.post("/assignments/{assignment_id}/start")
async def start(
    assignment_id: uuid.UUID,
    sm: SM,
    me: Caller,
    body: Annotated[StartIn | None, Body()] = None,
) -> dict:
    """CONFIRMED -> IN_PROGRESS. With a body, the worker proves the start code / QR token."""
    return await service.start_assignment(
        sm,
        me.user_id,
        assignment_id,
        start_code=body.start_code if body else None,
        qr_token=body.qr_token if body else None,
    )


@router.post("/assignments/{assignment_id}/complete")
async def complete(assignment_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    """The hirer closes work that is in progress without waiting for the worker's proof photo."""
    return await service.move_assignment(sm, me.user_id, assignment_id, "complete")


@router.post("/assignments/{assignment_id}/completion")
async def completion(
    assignment_id: uuid.UUID,
    sm: SM,
    me: Caller,
    body: CompletionIn | None = None,
) -> dict:
    """Two-step completion (mobile apps).

    Worker (body required): IN_PROGRESS -> COMPLETION_PENDING with after photo + note + payment flag.
    Client (no body): COMPLETION_PENDING -> COMPLETED (verification).
    """
    if body is not None:
        return await service.submit_completion(
            sm,
            me.user_id,
            assignment_id,
            after_photo_media_id=body.after_photo_media_id,
            completion_note=body.completion_note,
            payment_received_confirmed=body.payment_received_confirmed,
        )
    return await service.verify_completion(sm, me.user_id, assignment_id)


@router.post("/assignments/{assignment_id}/cancel")
async def cancel(
    assignment_id: uuid.UUID, sm: SM, me: Caller, reason: Annotated[CancelReason, Body(embed=True)] = "OTHER"
) -> dict:
    return await service.move_assignment(sm, me.user_id, assignment_id, "cancel", reason)
