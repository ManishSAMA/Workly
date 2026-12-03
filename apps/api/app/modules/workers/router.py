"""HTTP routes for workers (API §13 MVP subset, plus the public profile of API §17.2).
Thin by design: check the caller, call one service function."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.modules.identity.deps import Principal, current_principal, require_capability
from app.modules.identity.domain import Capability
from app.modules.workers import service
from app.modules.workers.schemas import AvailabilityIn, PortfolioIn, WorkerProfileIn

router = APIRouter(tags=["workers"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Worker = Annotated[Principal, Depends(require_capability(Capability.WORKER))]
Caller = Annotated[Principal, Depends(current_principal)]


@router.get("/worker/profile")
async def get_profile(sm: SM, me: Worker) -> dict:
    """The caller's own worker profile."""
    return await service.get_own_profile(sm, me.user_id)


@router.put("/worker/profile")
async def put_profile(body: WorkerProfileIn, sm: SM, me: Worker) -> dict:
    """Create or replace the profile (stays DRAFT until published)."""
    return await service.put_profile(sm, me.user_id, body)


@router.post("/worker/profile/publish")
async def publish(sm: SM, me: Worker) -> dict:
    """Make the profile visible in search and instant dispatch."""
    return await service.set_publication(sm, me.user_id, publish=True)


@router.post("/worker/profile/pause")
async def pause(sm: SM, me: Worker) -> dict:
    """Hide the profile from search and dispatch."""
    return await service.set_publication(sm, me.user_id, publish=False)


@router.put("/worker/availability")
async def put_availability(body: AvailabilityIn, sm: SM, me: Worker) -> dict:
    """Switch "available now" on or off."""
    return await service.set_availability(sm, me.user_id, body)


@router.post("/worker/portfolio", status_code=201)
async def add_portfolio(body: PortfolioIn, sm: SM, me: Worker) -> dict:
    """Add an uploaded PORTFOLIO picture to the profile."""
    return await service.add_portfolio_item(sm, me.user_id, body)


@router.delete("/worker/portfolio/{item_id}", status_code=204)
async def delete_portfolio(item_id: uuid.UUID, sm: SM, me: Worker) -> Response:
    await service.delete_portfolio_item(sm, me.user_id, item_id)
    return Response(status_code=204)


@router.get("/workers/{user_id}")
async def public_profile(user_id: uuid.UUID, sm: SM, _: Caller) -> dict:
    """A published worker's public profile (signed-in users only)."""
    return await service.get_public_profile(sm, user_id)
