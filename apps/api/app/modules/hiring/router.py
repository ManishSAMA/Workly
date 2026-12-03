"""HTTP routes for hiring (API §18 MVP subset, plus GET /jobs/{id}/dispatch and /applications)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.modules.hiring import service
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
    return await service.send_offer(sm, me.user_id, position_id, worker_user_id)


@router.get("/offers")
async def my_offers(sm: SM, me: Worker) -> dict:
    return {"items": await service.list_my_offers(sm, me.user_id)}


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
    return await service.apply(sm, me.user_id, position_id, message)


@router.get("/jobs/{job_id}/applications")
async def applications(job_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    return {"items": await service.list_applications(sm, me.user_id, job_id)}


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
async def start(assignment_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    return await service.move_assignment(sm, me.user_id, assignment_id, "start")


@router.post("/assignments/{assignment_id}/complete")
async def complete(assignment_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    """Either party marks the work done; both can then review each other."""
    return await service.move_assignment(sm, me.user_id, assignment_id, "complete")


@router.post("/assignments/{assignment_id}/cancel")
async def cancel(
    assignment_id: uuid.UUID, sm: SM, me: Caller, reason: Annotated[CancelReason, Body(embed=True)] = "OTHER"
) -> dict:
    return await service.move_assignment(sm, me.user_id, assignment_id, "cancel", reason)
