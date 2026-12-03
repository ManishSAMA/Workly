"""HTTP routes for matching: the ranked, explained candidate list for one position."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import NotFound
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import fetch_one
from app.modules.identity.deps import Principal, require_capability
from app.modules.identity.domain import Capability
from app.modules.matching.public import rank_candidates

router = APIRouter(tags=["matching"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Hirer = Annotated[Principal, Depends(require_capability(Capability.DEMAND))]


@router.get("/positions/{position_id}/candidates")
async def candidates(
    position_id: uuid.UUID, sm: SM, me: Hirer, limit: Annotated[int, Query(ge=1, le=100)] = 20
) -> dict:
    """Ranked workers for a position of the caller's own job, with score breakdown and reasons."""
    async with sm() as s:
        owned = await fetch_one(
            s,
            "SELECT 1 FROM job_positions p JOIN jobs j ON j.id = p.job_id WHERE p.id = :id AND j.owner_id = :u",
            id=position_id,
            u=me.user_id,
        )
        if owned is None:
            raise NotFound("NOT_FOUND")  # 404, not 403: do not reveal other people's jobs
        return {"items": await rank_candidates(s, position_id, limit)}
