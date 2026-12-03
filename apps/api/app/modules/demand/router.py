"""HTTP routes for demand (API §15): the hirer's (client's) own profile."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import NotFound
from app.core.ids import new_id
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_one
from app.modules.identity.deps import Principal, require_capability
from app.modules.identity.domain import Capability

router = APIRouter(prefix="/demand", tags=["demand"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Hirer = Annotated[Principal, Depends(require_capability(Capability.DEMAND))]

COLUMNS = "id, user_id, display_name, account_kind, business_name, locality_id, version"


class DemandProfileIn(StrictModel):
    display_name: str = Field(min_length=2, max_length=60)
    account_kind: str = Field(default="HOUSEHOLD", pattern="^(HOUSEHOLD|CONTRACTOR|EMPLOYER)$")
    business_name: str | None = Field(default=None, max_length=100)
    locality_id: uuid.UUID | None = None


@router.get("/profile")
async def get_profile(sm: SM, me: Hirer) -> dict:
    """The caller's hirer profile (created automatically with the DEMAND capability)."""
    async with sm() as s:
        row = await fetch_one(s, f"SELECT {COLUMNS} FROM demand_profiles WHERE user_id = :u", u=me.user_id)  # noqa: S608
    if row is None:
        raise NotFound("PROFILE_NOT_FOUND")
    return row


@router.put("/profile")
async def put_profile(body: DemandProfileIn, sm: SM, me: Hirer) -> dict:
    """Create or update the hirer profile."""
    async with sm() as s, s.begin():
        await execute(
            s,
            "INSERT INTO demand_profiles (id, user_id, display_name, account_kind, business_name, locality_id) "
            "VALUES (:id, :u, :n, :k, :b, :l) ON CONFLICT (user_id) DO UPDATE SET "
            "display_name = EXCLUDED.display_name, account_kind = EXCLUDED.account_kind, "
            "business_name = EXCLUDED.business_name, locality_id = EXCLUDED.locality_id, "
            "version = demand_profiles.version + 1, updated_at = now()",
            id=new_id(),
            u=me.user_id,
            n=body.display_name,
            k=body.account_kind,
            b=body.business_name,
            l=body.locality_id,
        )
        return await fetch_one(s, f"SELECT {COLUMNS} FROM demand_profiles WHERE user_id = :u", u=me.user_id)  # noqa: S608
