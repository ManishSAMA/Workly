"""HTTP routes for workers (API §13 MVP subset, plus the public profile of API §17.2).
Thin by design: check the caller, call one service function."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.ratelimit import enforce
from app.infra.db.engine import get_sessionmaker
from app.modules.identity.deps import Principal, current_principal, require_capability
from app.modules.identity.domain import Capability
from app.modules.workers import search as search_service
from app.modules.workers import service
from app.modules.workers.schemas import AvailabilityIn, PortfolioIn, WorkerProfileIn, WorkHistoryIn

router = APIRouter(tags=["workers"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Worker = Annotated[Principal, Depends(require_capability(Capability.WORKER))]
Hirer = Annotated[Principal, Depends(require_capability(Capability.DEMAND))]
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


@router.post("/worker/work-history", status_code=201)
async def add_work_history(body: WorkHistoryIn, sm: SM, me: Worker) -> dict:
    """Add one past job to the profile."""
    return await service.add_work_history(sm, me.user_id, body)


@router.delete("/worker/work-history/{item_id}", status_code=204)
async def delete_work_history(item_id: uuid.UUID, sm: SM, me: Worker) -> Response:
    await service.delete_work_history(sm, me.user_id, item_id)
    return Response(status_code=204)


@router.get("/workers")
async def search(
    sm: SM,
    me: Hirer,
    q: Annotated[str | None, Query(max_length=60)] = None,
    trade: Annotated[str | None, Query(max_length=40)] = None,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
    radius_km: Annotated[float, Query(ge=1, le=50)] = 25,
    available_now: bool = False,
    min_rating: Annotated[float | None, Query(ge=1, le=5)] = None,
    sort: search_service.Sort = "distance",
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=1000)] = 0,
) -> dict:
    """Search published workers. Pass lat and lng to get distances and to limit the radius."""
    await enforce(sm, "search", str(me.user_id))
    return await search_service.search_workers(
        sm,
        me.user_id,
        q=q,
        trade=trade,
        lat=lat,
        lng=lng,
        radius_km=radius_km,
        available_now=available_now,
        min_rating=min_rating,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.get("/workers/{user_id}")
async def public_profile(user_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    """A published worker's public profile (signed-in users only). Workers may preview their own."""
    return await service.get_public_profile(sm, user_id, viewer_id=me.user_id)
