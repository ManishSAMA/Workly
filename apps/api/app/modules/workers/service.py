"""Use cases for the workers module: the worker's own profile, availability and portfolio,
and the public profile that hirers see.

Each function opens one transaction (SAD §6.4). Location privacy (SAD §20.11): the exact
`base_location` is used only for matching; everything public shows `display_location`,
which is snapped to a ~500 m grid.
"""

import json
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.ids import new_id
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.catalog import public as catalog_public
from app.modules.media import public as media_public
from app.modules.safety import public as safety_public
from app.modules.verification import public as verification_public
from app.modules.workers.schemas import AvailabilityIn, PortfolioIn, WorkerProfileIn, WorkHistoryIn

type SM = async_sessionmaker[AsyncSession]

MAX_WORK_HISTORY = 20
MAX_PORTFOLIO = 12  # portfolio_items.sort_order CHECK 0..11

# ~0.005° ≈ 500 m: the public point never reveals the exact base location.
SNAP = "ST_SnapToGrid(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326), 0.005)::geography"


async def _profile_row(s: AsyncSession, user_id: uuid.UUID) -> dict | None:
    return await fetch_one(s, "SELECT * FROM worker_profiles WHERE user_id = :u", u=user_id)


async def _full_profile(s: AsyncSession, wp: dict, *, owner_view: bool) -> dict:
    """Profile with trades, skills, availability, rating and portfolio, as one dict."""
    trades = await fetch_all(
        s,
        "SELECT wt.trade_code, t.label_en, t.label_hi, wt.is_primary, wt.experience_years, wt.skill_level, "
        "wt.expected_hourly_paise, wt.expected_daily_paise, wt.expected_monthly_paise, wt.wage_negotiable "
        "FROM worker_trades wt JOIN trades t ON t.code = wt.trade_code WHERE wt.worker_id = :w "
        "ORDER BY wt.is_primary DESC, t.sort_order",
        w=wp["id"],
    )
    skills = await fetch_all(
        s,
        "SELECT s.code, s.trade_code, s.label_en, s.label_hi FROM worker_skills ws JOIN skills s ON s.code = ws.skill_code "
        "WHERE ws.worker_id = :w ORDER BY s.code",
        w=wp["id"],
    )
    avail = await fetch_one(
        s,
        "SELECT available_now_until, weekly_schedule, status_note FROM worker_availability WHERE worker_id = :w",
        w=wp["id"],
    )
    place = await fetch_one(
        s,
        "SELECT l.name_en, l.name_hi, l.city, ST_Y(wp.display_location::geometry) AS lat, "
        "ST_X(wp.display_location::geometry) AS lng FROM worker_profiles wp JOIN localities l ON l.id = wp.locality_id "
        "WHERE wp.id = :w",
        w=wp["id"],
    )
    rep = await fetch_one(
        s,
        "SELECT published_review_count, average_score, smoothed_score, completed_assignments "
        "FROM reputation_aggregates WHERE user_id = :u AND as_role = 'WORKER'",
        u=wp["user_id"],
    )
    items = await fetch_all(
        s,
        "SELECT id, media_id, trade_code, caption, source, sort_order FROM portfolio_items "
        "WHERE worker_id = :w AND moderation_state = 'VISIBLE' ORDER BY sort_order",
        w=wp["id"],
    )
    urls = await media_public.signed_urls(
        s, [i["media_id"] for i in items] + ([wp["photo_media_id"]] if wp["photo_media_id"] else [])
    )
    for i in items:
        i["url"] = urls.get(i["media_id"], "")
    now = datetime.now(UTC)
    until = avail["available_now_until"] if avail else None
    out = {
        "user_id": wp["user_id"],
        "display_name": wp["display_name"],
        "bio": wp["bio"],
        "photo_url": urls.get(wp["photo_media_id"]) if wp["photo_media_id"] else None,
        "locality": place,
        "service_radius_km": float(wp["service_radius_km"]),
        "trades": trades,
        "skills": skills,
        "available_now": bool(until and until > now),
        "available_now_until": until if until and until > now else None,
        "weekly_schedule": avail["weekly_schedule"] if avail else {},
        "status_note": avail["status_note"] if avail else None,
        "reputation": {
            "review_count": rep["published_review_count"] if rep else 0,
            "average_score": float(rep["average_score"]) if rep and rep["average_score"] else None,
            "smoothed_score": float(rep["smoothed_score"]) if rep else 4.0,  # prior for new workers (ADR-025)
            "completed_assignments": rep["completed_assignments"] if rep else 0,
        },
        "portfolio": items,
        "work_history": await fetch_all(
            s,
            "SELECT h.id, h.trade_code, t.label_en, t.label_hi, h.title, h.description, h.employer_label, h.start_year, "
            "h.end_year FROM worker_work_history h JOIN trades t ON t.code = h.trade_code "
            "WHERE h.worker_id = :w AND h.moderation_state = 'VISIBLE' "
            "ORDER BY COALESCE(h.end_year, 9999) DESC, h.start_year DESC NULLS LAST",
            w=wp["id"],
        ),
        "badges": await verification_public.get_badges(s, wp["user_id"]),
    }
    if owner_view:
        out |= {
            "id": wp["id"],
            "locality_id": wp["locality_id"],
            "photo_media_id": wp["photo_media_id"],
            "publication_state": wp["publication_state"],
            "preferences": wp["preferences"],
            "version": wp["version"],
        }
    return out


async def get_own_profile(sm: SM, user_id: uuid.UUID) -> dict:
    """The caller's own profile. 404 PROFILE_NOT_FOUND before the first PUT."""
    async with sm() as s:
        wp = await _profile_row(s, user_id)
        if wp is None:
            raise NotFound("PROFILE_NOT_FOUND")
        return await _full_profile(s, wp, owner_view=True)


async def put_profile(sm: SM, user_id: uuid.UUID, body: WorkerProfileIn) -> dict:
    """Create or replace the caller's profile, trades and skills (API §13.2). Starts as DRAFT."""
    async with sm() as s, s.begin():
        locality = await catalog_public.resolve_locality(s, body.locality_id)
        if locality is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"locality_id": "UNKNOWN_LOCALITY"})
        trade_codes = [t.trade_code for t in body.trades]
        for code in trade_codes:
            if await catalog_public.get_trade(s, code) is None:
                raise ValidationFailed("VALIDATION_FAILED", fields={"trades": "UNKNOWN_TRADE"})
        if body.skills:
            known = await fetch_all(
                s,
                "SELECT code FROM skills WHERE code = ANY(:c) AND trade_code = ANY(:t) AND is_active",
                c=body.skills,
                t=trade_codes,
            )
            if len(known) != len(set(body.skills)):
                raise ValidationFailed("VALIDATION_FAILED", fields={"skills": "UNKNOWN_SKILL_FOR_TRADES"})
        if body.photo_media_id:
            await media_public.require_own_media(s, body.photo_media_id, user_id, "PROFILE_PHOTO")

        existing = await _profile_row(s, user_id)
        # Saving without a point keeps the pin set earlier; only a new area moves it to that area's centre.
        keep_point = body.lat is None and existing is not None and existing["locality_id"] == body.locality_id
        lat, lng = (body.lat, body.lng) if body.lat is not None else (locality["lat"], locality["lng"])
        worker_id = existing["id"] if existing else new_id()
        params = {
            "id": worker_id,
            "u": user_id,
            "name": body.display_name,
            "bio": body.bio,
            "photo": body.photo_media_id,
            "loc": body.locality_id,
            "lat": lat,
            "lng": lng,
            "prec": "DEVICE" if body.lat is not None else "LOCALITY",
            "radius": body.service_radius_km,
            "prefs": json.dumps(body.preferences),
        }
        if existing:
            await execute(
                s,
                "UPDATE worker_profiles SET display_name = :name, bio = :bio, photo_media_id = :photo, "  # noqa: S608  only fixed SQL fragments are interpolated
                "locality_id = :loc, "
                + (
                    ""
                    if keep_point
                    else "base_location = ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, "
                    f"display_location = {SNAP}, location_precision = :prec, "
                )
                + "service_radius_km = :radius, "
                "preferences = CAST(:prefs AS jsonb), version = version + 1, updated_at = now() WHERE id = :id",
                **params,
            )
        else:
            await execute(
                s,
                "INSERT INTO worker_profiles (id, user_id, display_name, bio, photo_media_id, locality_id, "  # noqa: S608  only fixed SQL fragments are interpolated
                "base_location, display_location, location_precision, service_radius_km, preferences) "
                "VALUES (:id, :u, :name, :bio, :photo, :loc, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, "
                f"{SNAP}, :prec, :radius, CAST(:prefs AS jsonb))",
                **params,
            )
            await execute(s, "INSERT INTO worker_availability (worker_id) VALUES (:w)", w=worker_id)
        if body.photo_media_id:
            await media_public.link_to_worker_profile(s, body.photo_media_id, worker_id)

        await execute(s, "DELETE FROM worker_trades WHERE worker_id = :w", w=worker_id)
        for t in body.trades:
            await execute(
                s,
                "INSERT INTO worker_trades (worker_id, trade_code, is_primary, experience_years, skill_level, "
                "expected_hourly_paise, expected_daily_paise, expected_monthly_paise, wage_negotiable) "
                "VALUES (:w, :code, :prim, :yrs, :lvl, :h, :d, :m, :neg)",
                w=worker_id,
                code=t.trade_code,
                prim=t.is_primary,
                yrs=t.experience_years,
                lvl=t.skill_level,
                h=t.expected_hourly_paise,
                d=t.expected_daily_paise,
                m=t.expected_monthly_paise,
                neg=t.wage_negotiable,
            )
        await execute(s, "DELETE FROM worker_skills WHERE worker_id = :w", w=worker_id)
        for code in set(body.skills):
            await execute(s, "INSERT INTO worker_skills (worker_id, skill_code) VALUES (:w, :c)", w=worker_id, c=code)
    return await get_own_profile(sm, user_id)


async def set_publication(sm: SM, user_id: uuid.UUID, publish: bool) -> dict:
    """Publish (visible in search and dispatch) or pause the profile (API §13.4–13.5)."""
    async with sm() as s, s.begin():
        wp = await _profile_row(s, user_id)
        if wp is None:
            raise NotFound("PROFILE_NOT_FOUND")
        if wp["publication_state"] == "SUSPENDED":
            raise Conflict("PROFILE_SUSPENDED")
        await execute(
            s,
            "UPDATE worker_profiles SET publication_state = :st, published_at = COALESCE(published_at, now()), "
            "version = version + 1, updated_at = now() WHERE id = :id",
            st="PUBLISHED" if publish else "PAUSED",
            id=wp["id"],
        )
    return await get_own_profile(sm, user_id)


async def set_availability(sm: SM, user_id: uuid.UUID, body: AvailabilityIn) -> dict:
    """Switch "available now" on (for `hours`) or off, and optionally save the weekly schedule."""
    until = datetime.now(UTC) + timedelta(hours=body.hours) if body.available_now else None
    async with sm() as s, s.begin():
        wp = await _profile_row(s, user_id)
        if wp is None:
            raise NotFound("PROFILE_NOT_FOUND")
        await execute(
            s,
            "UPDATE worker_availability SET available_now_until = :until, "
            "weekly_schedule = COALESCE(CAST(:ws AS jsonb), weekly_schedule), "
            "status_note = CASE WHEN CAST(:keep_note AS boolean) THEN status_note ELSE :note END, version = version + 1, updated_at = now() WHERE worker_id = :w",
            until=until,
            ws=json.dumps(body.weekly_schedule) if body.weekly_schedule is not None else None,
            note=body.status_note,
            keep_note="status_note" not in body.model_fields_set,  # the on/off switch must not erase it
            w=wp["id"],
        )
    return {"available_now": until is not None, "available_now_until": until}


async def add_portfolio_item(sm: SM, user_id: uuid.UUID, body: PortfolioIn) -> dict:
    """Attach an uploaded PORTFOLIO picture to the profile (max 12)."""
    async with sm() as s, s.begin():
        wp = await _profile_row(s, user_id)
        if wp is None:
            raise NotFound("PROFILE_NOT_FOUND")
        await media_public.require_own_media(s, body.media_id, user_id, "PORTFOLIO")
        count = await fetch_one(s, "SELECT count(*) AS n FROM portfolio_items WHERE worker_id = :w", w=wp["id"])
        if count and count["n"] >= MAX_PORTFOLIO:
            raise ValidationFailed("VALIDATION_FAILED", fields={"media_id": "MAX_ITEMS"})
        item_id = new_id()
        await execute(
            s,
            "INSERT INTO portfolio_items (id, worker_id, media_id, trade_code, caption, source, sort_order) "
            "VALUES (:id, :w, :m, :t, :c, 'SELF_DECLARED', :o)",
            id=item_id,
            w=wp["id"],
            m=body.media_id,
            t=body.trade_code,
            c=body.caption,
            o=count["n"] if count else 0,
        )
        await media_public.link_to_worker_profile(s, body.media_id, wp["id"])
        url = await media_public.signed_url(body.media_id, session=s)
    return {"id": item_id, "media_id": body.media_id, "caption": body.caption, "url": url}


async def delete_portfolio_item(sm: SM, user_id: uuid.UUID, item_id: uuid.UUID) -> None:
    """Remove a portfolio item the caller owns, and its picture."""
    async with sm() as s, s.begin():
        gone = await fetch_one(
            s,
            "DELETE FROM portfolio_items pi USING worker_profiles wp "
            "WHERE pi.id = :id AND pi.worker_id = wp.id AND wp.user_id = :u RETURNING pi.media_id, pi.worker_id, "
            "pi.sort_order",
            id=item_id,
            u=user_id,
        )
        if gone is None:
            raise NotFound("NOT_FOUND")
        await execute(  # close the gap, so the next picture gets a free place (sort_order is 0..11)
            s,
            "UPDATE portfolio_items SET sort_order = sort_order - 1 WHERE worker_id = :w AND sort_order > :o",
            w=gone["worker_id"],
            o=gone["sort_order"],
        )
        keys = await media_public.delete_media(s, gone["media_id"])
    await media_public.delete_objects(keys)


async def add_work_history(sm: SM, user_id: uuid.UUID, body: WorkHistoryIn) -> dict:
    """Add one past job to the profile (max 20)."""
    async with sm() as s, s.begin():
        wp = await _profile_row(s, user_id)
        if wp is None:
            raise NotFound("PROFILE_NOT_FOUND")
        if await catalog_public.get_trade(s, body.trade_code) is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"trade_code": "UNKNOWN_TRADE"})
        count = await fetch_one(s, "SELECT count(*) AS n FROM worker_work_history WHERE worker_id = :w", w=wp["id"])
        if count and count["n"] >= MAX_WORK_HISTORY:
            raise ValidationFailed("VALIDATION_FAILED", fields={"title": "MAX_ITEMS"})
        item_id = new_id()
        await execute(
            s,
            "INSERT INTO worker_work_history (id, worker_id, trade_code, title, description, employer_label, "
            "start_year, end_year) VALUES (:id, :w, :t, :title, :d, :e, :sy, :ey)",
            id=item_id,
            w=wp["id"],
            t=body.trade_code,
            title=body.title,
            d=body.description,
            e=body.employer_label,
            sy=body.start_year,
            ey=body.end_year,
        )
    return {"id": item_id, **body.model_dump()}


async def delete_work_history(sm: SM, user_id: uuid.UUID, item_id: uuid.UUID) -> None:
    async with sm() as s, s.begin():
        n = await execute(
            s,
            "DELETE FROM worker_work_history h USING worker_profiles wp "
            "WHERE h.id = :id AND h.worker_id = wp.id AND wp.user_id = :u",
            id=item_id,
            u=user_id,
        )
    if n == 0:
        raise NotFound("NOT_FOUND")


async def get_public_profile(sm: SM, user_id: uuid.UUID, viewer_id: uuid.UUID) -> dict:
    """What a hirer sees (API §17.2): published profiles only, no exact location, no phone.

    A worker may open their own page before publishing it, to preview what hirers will see.
    """
    async with sm() as s:
        wp = await _profile_row(s, user_id)
        if wp is None or (wp["publication_state"] != "PUBLISHED" and viewer_id != user_id):
            raise NotFound("NOT_FOUND")
        if await safety_public.is_blocked_between(s, viewer_id, user_id):
            raise NotFound("NOT_FOUND")
        return await _full_profile(s, wp, owner_view=False)
