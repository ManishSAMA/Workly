"""HTTP routes for catalog (API §11): read-only reference data. Public, no sign-in needed."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import fetch_all

router = APIRouter(prefix="/catalog", tags=["catalog"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]


@router.get("/trades")
async def list_trades(sm: SM) -> dict:
    """Active trades in display order: plumber, electrician, ..."""
    async with sm() as s:
        items = await fetch_all(
            s, "SELECT code, label_en, label_hi, synonyms, sort_order FROM trades WHERE is_active ORDER BY sort_order"
        )
    return {"items": items}


@router.get("/skills")
async def list_skills(sm: SM, trade: Annotated[list[str] | None, Query()] = None) -> dict:
    """Active skills, optionally only for the given trade code(s)."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT code, trade_code, label_en, label_hi FROM skills "
            "WHERE is_active AND (CAST(:trades AS text[]) IS NULL OR trade_code = ANY(CAST(:trades AS text[]))) "
            "ORDER BY trade_code, code",
            trades=trade,
        )
    return {"items": items}


@router.get("/localities")
async def list_localities(
    sm: SM,
    q: Annotated[str | None, Query(max_length=60)] = None,
    near_lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    near_lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> dict:
    """Locality search by name (fuzzy) or nearest to a point. With neither, the first `limit` by name."""
    near = near_lat is not None and near_lng is not None
    order = (
        "ST_Distance(centroid, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography)"
        if near
        else ("similarity(name_en, :q) DESC" if q else "name_en")
    )
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT id, name_en, name_hi, city, state, ST_Y(centroid::geometry) AS lat, ST_X(centroid::geometry) AS lng "  # noqa: S608  only fixed SQL fragments are interpolated
            "FROM localities WHERE is_active "
            "AND (CAST(:q AS text) IS NULL OR name_en ILIKE '%' || :q || '%' OR name_hi ILIKE '%' || :q || '%' "
            "     OR name_en % :q) "
            f"ORDER BY {order} LIMIT :limit",  # noqa: S608  `order` is one of three fixed strings above
            q=q,
            lat=near_lat,
            lng=near_lng,
            limit=limit,
        )
    return {"items": items}
