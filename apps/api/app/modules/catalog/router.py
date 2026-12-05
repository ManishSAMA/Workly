"""HTTP routes for catalog (API §11): read-only reference data. Public, no sign-in needed."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import fetch_all, fetch_one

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


@router.get("/service-forms")
async def list_service_forms(sm: SM) -> dict:
    """The dynamic service-request form: every trade with its issue categories and checklist options."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT sf.trade_code, t.label_en AS trade_label, sf.issue_categories, sf.checklist_options "
            "FROM service_forms sf JOIN trades t ON t.code = sf.trade_code AND t.is_active "
            "ORDER BY t.sort_order",
        )
    return {"items": items}


@router.get("/supply")
async def supply(
    sm: SM,
    trade_code: Annotated[str, Query(max_length=40)],
    lat: Annotated[float, Query(ge=-90, le=90)],
    lng: Annotated[float, Query(ge=-180, le=180)],
) -> dict:
    """How many published workers of this trade serve this point, how many are available now, and the
    typical minutes to an accept for instant jobs of this trade (median, last 30 days; null without data).
    Counts only: no worker is identified. Shown above "Post job" (no sign-in needed)."""
    async with sm() as s:
        counts = await fetch_one(
            s,
            "SELECT count(*) AS nearby, count(*) FILTER (WHERE wa.available_now_until > now()) AS available "
            "FROM worker_profiles wp JOIN worker_trades wt ON wt.worker_id = wp.id AND wt.trade_code = :t "
            "LEFT JOIN worker_availability wa ON wa.worker_id = wp.id "
            "WHERE wp.publication_state = 'PUBLISHED' AND ST_DWithin(wp.base_location, "
            "ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, wp.service_radius_km * 1000)",
            t=trade_code,
            lat=lat,
            lng=lng,
        )
        typical = await fetch_one(
            s,
            "SELECT percentile_cont(0.5) WITHIN GROUP "
            "(ORDER BY extract(epoch FROM a.created_at - j.published_at) / 60.0) AS minutes "
            "FROM assignments a JOIN jobs j ON j.id = a.job_id JOIN job_positions p ON p.id = a.position_id "
            "WHERE j.demand_type = 'INSTANT' AND p.trade_code = :t AND j.published_at IS NOT NULL "
            "AND a.created_at > now() - interval '30 days'",
            t=trade_code,
        )
    minutes = typical["minutes"] if typical else None
    return {
        "trade_code": trade_code,
        "workers_nearby": counts["nearby"] if counts else 0,
        "available_now": counts["available"] if counts else 0,
        "typical_accept_min": max(1, round(float(minutes))) if minutes is not None else None,
    }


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
