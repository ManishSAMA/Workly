"""HTTP routes for jobs (API §16, MVP subset). Thin: check the caller, call one service function."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Forbidden
from app.infra.db.engine import get_sessionmaker
from app.modules.identity.deps import Principal, current_principal, require_capability
from app.modules.identity.domain import Capability
from app.modules.jobs import service
from app.modules.jobs.schemas import JobIn

router = APIRouter(prefix="/jobs", tags=["jobs"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Hirer = Annotated[Principal, Depends(require_capability(Capability.DEMAND))]
Caller = Annotated[Principal, Depends(current_principal)]


@router.get("")
async def list_jobs(sm: SM, me: Caller, view: Annotated[Literal["mine", "feed"], Query()] = "mine") -> dict:
    """`mine`: the hirer's own jobs. `feed`: open jobs near the worker, in the worker's trades."""
    needed = Capability.DEMAND if view == "mine" else Capability.WORKER
    if needed not in me.capabilities:
        raise Forbidden("FORBIDDEN", fields={"capability": needed.value})
    items = await (service.list_my_jobs(sm, me.user_id) if view == "mine" else service.job_feed(sm, me.user_id))
    return {"items": items}


@router.post("", status_code=201)
async def create_job(body: JobIn, sm: SM, me: Hirer) -> dict:
    """Create a draft job. Nothing is visible to workers until it is published."""
    return await service.create_job(sm, me.user_id, body)


@router.get("/{job_id}")
async def get_job(job_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    return await service.get_job(sm, me.user_id, job_id)


@router.post("/{job_id}/publish")
async def publish(job_id: uuid.UUID, sm: SM, me: Hirer) -> dict:
    """Open the job. An INSTANT job immediately sends offers to the 5 best-ranked workers."""
    return await service.publish_job(sm, me.user_id, job_id)


@router.post("/{job_id}/cancel")
async def cancel(
    job_id: uuid.UUID, sm: SM, me: Hirer, reason: Annotated[str | None, Body(embed=True, max_length=300)] = None
) -> dict:
    return await service.cancel_job(sm, me.user_id, job_id, reason)
