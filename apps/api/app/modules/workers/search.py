"""Worker search for hirers: filter by trade, name, distance, rating and availability (API §17.1).

Distances are measured to `display_location`, the public point snapped to ~500 m, never to the
exact base location: otherwise a few searches from different points could work out where
somebody lives.
"""

import uuid
from typing import Literal

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.sql import fetch_all
from app.modules.media import public as media_public
from app.modules.safety import public as safety_public

type SM = async_sessionmaker[AsyncSession]
Sort = Literal["distance", "rating", "experience"]

_HERE = "ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography"
_ORDER = {
    "distance": "distance_km NULLS LAST, rating DESC",
    "rating": "rating DESC, review_count DESC",
    "experience": "experience_years DESC, rating DESC",
}


async def search_workers(
    sm: SM,
    me: uuid.UUID,
    *,
    q: str | None = None,
    trade: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float = 25,
    available_now: bool = False,
    min_rating: float | None = None,
    sort: Sort = "distance",
    limit: int = 20,
    offset: int = 0,
) -> dict:
    """One page of published workers: {items, has_more}. `q` matches the name or the bio."""
    located = lat is not None and lng is not None
    distance = f"ROUND((ST_Distance(wp.display_location, {_HERE}) / 1000.0)::numeric, 1)" if located else "NULL"
    where = [
        "wp.publication_state = 'PUBLISHED'",
        "u.status = 'ACTIVE'",
        "wp.user_id <> :me",
        safety_public.not_blocked_sql("wp.user_id", ":me"),
    ]
    params: dict[str, object] = {"me": me, "n": limit + 1, "off": offset}
    if located:
        where.append(f"ST_DWithin(wp.display_location, {_HERE}, :radius_m)")
        params |= {"lat": lat, "lng": lng, "radius_m": radius_km * 1000}
    # With a trade filter the card shows that trade; without one, the worker's main trade.
    if trade:
        where.append("wt.trade_code = :trade")
        params["trade"] = trade
    else:
        where.append("wt.is_primary")
    if q and q.strip():
        where.append("(wp.display_name ILIKE :q ESCAPE '\\' OR wp.bio ILIKE :q ESCAPE '\\')")
        escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params["q"] = f"%{escaped}%"
    if available_now:
        where.append("wa.available_now_until > now()")
    if min_rating is not None:
        where.append("ra.published_review_count > 0 AND ra.average_score >= :min_rating")
        params["min_rating"] = min_rating
    async with sm() as s:
        rows = await fetch_all(
            s,
            "SELECT wp.user_id, wp.display_name, wp.bio, wp.photo_media_id, l.name_en AS locality_name, l.city, "  # noqa: S608  only fixed SQL fragments are interpolated
            f"{distance} AS distance_km, wt.trade_code, t.label_en AS trade_label, wt.experience_years, "
            "wt.expected_hourly_paise, wt.expected_daily_paise, wt.expected_monthly_paise, wt.wage_negotiable, "
            "COALESCE(wa.available_now_until > now(), false) AS available_now, "
            "COALESCE(ra.smoothed_score, 4.0) AS rating, COALESCE(ra.published_review_count, 0) AS review_count, "
            "COALESCE(ra.completed_assignments, 0) AS completed_assignments "
            "FROM worker_profiles wp JOIN users u ON u.id = wp.user_id JOIN localities l ON l.id = wp.locality_id "
            "JOIN worker_trades wt ON wt.worker_id = wp.id JOIN trades t ON t.code = wt.trade_code "
            "LEFT JOIN worker_availability wa ON wa.worker_id = wp.id "
            "LEFT JOIN reputation_aggregates ra ON ra.user_id = wp.user_id AND ra.as_role = 'WORKER' "
            f"WHERE {' AND '.join(where)} ORDER BY {_ORDER[sort]}, wp.user_id LIMIT :n OFFSET :off",
            **params,
        )
        items = rows[:limit]
        urls = await media_public.signed_urls(s, [r["photo_media_id"] for r in items if r["photo_media_id"]])
    for r in items:
        photo = r.pop("photo_media_id")
        r["photo_url"] = urls.get(photo) if photo else None
        r["rating"] = float(r["rating"])
        r["distance_km"] = float(r["distance_km"]) if r["distance_km"] is not None else None
    return {"items": items, "has_more": len(rows) > limit}
