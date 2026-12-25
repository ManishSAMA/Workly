"""Use cases for the jobs module: create, publish, cancel, read; and the worker's job feed.

Life of a job (MVP):  DRAFT --publish--> OPEN --hires--> PARTIALLY_FILLED / FILLED
                      --all work done--> COMPLETED;   any non-final state --cancel--> CANCELLED
Revision 1 (the terms a worker accepts, JOB-009) is written when the job is created; the MVP
has no "edit after publish", so it never changes.
Publishing an INSTANT job starts instant dispatch (hiring module): offers to the top 5.
"""

import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.core.errors import Conflict, NotFound, RateLimited, ValidationFailed
from app.core.ids import new_id
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.catalog import public as catalog_public
from app.modules.demand import public as demand_public
from app.modules.hiring import public as hiring_public
from app.modules.jobs.schemas import JobIn
from app.modules.media import public as media_public
from app.modules.realtime import public as realtime
from app.modules.safety import public as safety_public

type SM = async_sessionmaker[AsyncSession]

FINAL = ("COMPLETED", "CLOSED", "CANCELLED", "EXPIRED")
REPOSTABLE = ("COMPLETED", "CANCELLED", "EXPIRED")
DEFAULT_OPEN_DAYS = 14
DAILY_JOB_POST_LIMIT = 5  # per client per IST day (mobile MVP guardrail)
SNAP = "ST_SnapToGrid(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326), 0.005)::geography"
JOB_COLUMNS = """j.id, j.owner_id, j.demand_type, j.status, j.title, j.locality_id, l.name_en AS locality_name,
  l.city, ST_Y(j.display_location::geometry) AS lat, ST_X(j.display_location::geometry) AS lng,
  j.search_radius_km, j.start_at, j.end_at, j.arrive_within_min, j.duration_days, j.employment_type,
  j.dispatch_status, j.published_at, j.expires_at, j.created_at, j.issue_category, j.checklist,
  j.before_photo_media_id, j.reposted_from_id, r.content->>'description' AS description"""


async def _enforce_daily_limit(s: AsyncSession, owner_id: uuid.UUID) -> None:
    """429 DAILY_JOB_LIMIT_REACHED once a client has created 5 jobs today (IST day window)."""
    row = await fetch_one(
        s,
        "SELECT count(*) AS n FROM jobs WHERE owner_id = :o AND created_at >= "
        "(date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')",
        o=owner_id,
    )
    if row and row["n"] >= DAILY_JOB_POST_LIMIT:
        raise RateLimited(
            "DAILY_JOB_LIMIT_REACHED",
            "You have reached the daily limit of 5 job posts. Please try again tomorrow.",
        )


async def _validate_issue_category(s: AsyncSession, issue_category: str | None, trade_code: str) -> None:
    """The dynamic form's issue category must exist for the job's trade (422 otherwise)."""
    if issue_category is None:
        return
    form = await fetch_one(s, "SELECT issue_categories FROM service_forms WHERE trade_code = :t", t=trade_code)
    known = {c["code"] for c in (form["issue_categories"] if form else [])}
    if issue_category not in known:
        raise ValidationFailed("VALIDATION_FAILED", fields={"issue_category": "UNKNOWN_ISSUE_CATEGORY"})


async def _positions(s: AsyncSession, job_id: uuid.UUID) -> list[dict]:
    return await fetch_all(
        s,
        "SELECT p.id, p.trade_code, t.label_en AS trade_label, p.required_skills, p.openings, p.filled_count, "
        "p.min_experience_years, p.pay_paise, p.pay_unit, p.pay_negotiable, p.benefits, p.status "
        "FROM job_positions p JOIN trades t ON t.code = p.trade_code WHERE p.job_id = :j ORDER BY p.created_at",
        j=job_id,
    )


async def _positions_for_jobs(s: AsyncSession, job_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[dict[str, Any]]]:
    """Load positions for many jobs in one query, preserving each job's created_at order."""
    grouped: dict[uuid.UUID, list[dict[str, Any]]] = {job_id: [] for job_id in job_ids}
    if not job_ids:
        return grouped
    rows = await fetch_all(
        s,
        "SELECT p.job_id, p.id, p.trade_code, t.label_en AS trade_label, p.required_skills, p.openings, "
        "p.filled_count, p.min_experience_years, p.pay_paise, p.pay_unit, p.pay_negotiable, p.benefits, p.status "
        "FROM job_positions p JOIN trades t ON t.code = p.trade_code "
        "WHERE p.job_id = ANY(CAST(:ids AS uuid[])) ORDER BY p.job_id, p.created_at",
        ids=job_ids,
    )
    for row in rows:
        job_id = row.pop("job_id")
        grouped[job_id].append(row)
    return grouped


async def _job(s: AsyncSession, job_id: uuid.UUID) -> dict | None:
    return await fetch_one(
        s,
        f"SELECT {JOB_COLUMNS}, j.address_line FROM jobs j JOIN localities l ON l.id = j.locality_id "  # noqa: S608
        "LEFT JOIN job_revisions r ON r.id = j.current_revision_id WHERE j.id = :id",
        id=job_id,
    )


async def _owner_detail(s: AsyncSession, job: dict) -> dict:
    job["positions"] = await _positions(s, job["id"])
    media = await fetch_all(s, "SELECT media_id FROM job_media WHERE job_id = :j ORDER BY sort_order", j=job["id"])
    ids = [m["media_id"] for m in media]
    if job.get("before_photo_media_id"):
        ids.append(job["before_photo_media_id"])
    urls = await media_public.signed_urls(s, ids)
    job["photos"] = [{"media_id": m["media_id"], "url": urls.get(m["media_id"], "")} for m in media]
    job["before_photo_url"] = (
        urls.get(job.get("before_photo_media_id"), "") if job.get("before_photo_media_id") else None
    )
    return job


async def create_job(sm: SM, owner_id: uuid.UUID, body: JobIn) -> dict:
    """Create a DRAFT job with its positions, photos and revision 1 (API §16.2)."""
    async with sm() as s, s.begin():
        await _enforce_daily_limit(s, owner_id)
        locality = await catalog_public.resolve_locality(s, body.locality_id)
        if locality is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"locality_id": "UNKNOWN_LOCALITY"})
        for p in body.positions:
            if await catalog_public.get_trade(s, p.trade_code) is None:
                raise ValidationFailed("VALIDATION_FAILED", fields={"positions.trade_code": "UNKNOWN_TRADE"})
            if p.required_skills:
                known = await fetch_all(
                    s,
                    "SELECT code FROM skills WHERE code = ANY(:c) AND trade_code = :t",
                    c=p.required_skills,
                    t=p.trade_code,
                )
                if len(known) != len(set(p.required_skills)):
                    raise ValidationFailed("VALIDATION_FAILED", fields={"positions.required_skills": "UNKNOWN_SKILL"})
        await _validate_issue_category(s, body.issue_category, body.positions[0].trade_code)
        for media_id in body.media_ids:
            await media_public.require_own_media(s, media_id, owner_id, "JOB_PHOTO")
        if body.before_photo_media_id:
            await media_public.require_own_media(s, body.before_photo_media_id, owner_id, "JOB_PHOTO")

        job_id, rev_id = new_id(), new_id()
        lat, lng = (body.lat, body.lng) if body.lat is not None else (locality["lat"], locality["lng"])
        start_at = body.start_at or (datetime.now(UTC) if body.demand_type == "INSTANT" else None)
        end_at = start_at + timedelta(days=body.duration_days) if start_at and body.duration_days else None
        await execute(
            s,
            "INSERT INTO jobs (id, owner_id, demand_type, title, locality_id, location, display_location, address_line, "  # noqa: S608  only fixed SQL fragments are interpolated
            "search_radius_km, start_at, end_at, arrive_within_min, duration_days, employment_type, "
            "issue_category, checklist, before_photo_media_id) "
            "VALUES (:id, :owner, :type, :title, :loc, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, "
            f"{SNAP}, :addr, :radius, :start, :end, :arrive, :days, :emp, "
            ":issue, CAST(:checklist AS jsonb), :before_photo)",
            id=job_id,
            owner=owner_id,
            type=body.demand_type,
            title=body.title,
            loc=body.locality_id,
            lat=lat,
            lng=lng,
            addr=body.address_line,
            radius=body.search_radius_km,
            start=start_at,
            end=end_at,
            arrive=body.arrive_within_min,
            days=body.duration_days,
            emp=body.employment_type,
            issue=body.issue_category,
            checklist=json.dumps(body.checklist),
            before_photo=body.before_photo_media_id,
        )
        for p in body.positions:
            await execute(
                s,
                "INSERT INTO job_positions (id, job_id, trade_code, required_skills, openings, min_experience_years, "
                "pay_paise, pay_unit, pay_negotiable, benefits) "
                "VALUES (:id, :job, :trade, :skills, :open, :minexp, :pay, :unit, :neg, CAST(:ben AS jsonb))",
                id=new_id(),
                job=job_id,
                trade=p.trade_code,
                skills=p.required_skills,
                open=p.openings,
                minexp=p.min_experience_years,
                pay=p.pay_paise,
                unit=p.pay_unit,
                neg=p.pay_negotiable,
                ben=json.dumps(p.benefits),
            )
        content = body.model_dump(mode="json", exclude={"media_ids", "lat", "lng"})
        await execute(
            s,
            "INSERT INTO job_revisions (id, job_id, revision_no, content, is_material_change, created_by) "
            "VALUES (:id, :job, 1, CAST(:c AS jsonb), true, :by)",
            id=rev_id,
            job=job_id,
            c=json.dumps(content),
            by=owner_id,
        )
        await execute(s, "UPDATE jobs SET current_revision_id = :r WHERE id = :j", r=rev_id, j=job_id)
        demand_profile_id = await demand_public.get_profile_id(s, owner_id)
        for i, media_id in enumerate(body.media_ids):
            await execute(
                s, "INSERT INTO job_media (job_id, media_id, sort_order) VALUES (:j, :m, :o)", j=job_id, m=media_id, o=i
            )
            if demand_profile_id:
                await media_public.link_to_demand_profile(s, media_id, demand_profile_id)
        return await _owner_detail(s, await _job(s, job_id))


async def _owned(s: AsyncSession, job_id: uuid.UUID, owner_id: uuid.UUID, *, lock: bool = False) -> dict:
    row = await fetch_one(
        s,
        "SELECT * FROM jobs WHERE id = :id AND owner_id = :o" + (" FOR UPDATE" if lock else ""),  # noqa: S608  only fixed SQL fragments are interpolated
        id=job_id,
        o=owner_id,
    )
    if row is None:
        raise NotFound("NOT_FOUND")
    return row


async def publish_job(sm: SM, owner_id: uuid.UUID, job_id: uuid.UUID) -> dict:
    """DRAFT -> OPEN (API §16.5). INSTANT jobs then send offers to the 5 best workers at once."""
    async with sm() as s, s.begin():
        job = await _owned(s, job_id, owner_id, lock=True)
        if job["status"] != "DRAFT":
            raise Conflict("INVALID_STATE", fields={"status": job["status"]})
        # Posts per day are limited: a draft created today was already counted at create time.
        day_start = "(date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')"
        row = await fetch_one(
            s,
            "SELECT count(*) AS n FROM jobs WHERE owner_id = :o AND id <> :id AND created_at >= " + day_start,  # noqa: S608  fixed SQL fragment
            o=owner_id,
            id=job_id,
        )
        if row and row["n"] >= DAILY_JOB_POST_LIMIT:
            raise RateLimited(
                "DAILY_JOB_LIMIT_REACHED",
                "You have reached the daily limit of 5 job posts. Please try again tomorrow.",
            )
        rev = await fetch_one(s, "SELECT content FROM job_revisions WHERE id = :r", r=job["current_revision_id"])
        days = int((rev["content"] if rev else {}).get("expires_in_days") or DEFAULT_OPEN_DAYS)
        ttl = (
            timedelta(minutes=settings.instant_job_ttl_min) if job["demand_type"] == "INSTANT" else timedelta(days=days)
        )
        await execute(
            s,
            "UPDATE jobs SET status = 'OPEN', published_at = now(), expires_at = now() + :ttl, "
            "dispatch_status = CASE WHEN demand_type = 'INSTANT' THEN 'ACTIVE' END, "
            "version = version + 1, updated_at = now() WHERE id = :id",
            ttl=ttl,
            id=job_id,
        )
        dispatch = None
        if job["demand_type"] == "INSTANT":
            dispatch = await hiring_public.start_instant_dispatch(s, job_id)
        out = await _owner_detail(s, await _job(s, job_id))
        out["dispatch"] = dispatch
        result = out
    if result["demand_type"] == "INSTANT" and result["status"] == "OPEN":
        await realtime.emit_job_created(
            {
                "job_id": str(job_id),
                "title": result["title"],
                "issue_category": result.get("issue_category"),
                "checklist": result.get("checklist") or [],
                "trade_codes": [p["trade_code"] for p in result.get("positions", [])],
                "locality_name": result.get("locality_name"),
                "lat": result.get("lat"),
                "lng": result.get("lng"),
                "pay_paise": result["positions"][0]["pay_paise"] if result.get("positions") else None,
            }
        )
    return result


async def _delete_draft(s: AsyncSession, job_id: uuid.UUID) -> None:
    """Remove an unpublished job and its parts. Its pictures stay in the owner's media."""
    await execute(s, "UPDATE jobs SET current_revision_id = NULL WHERE id = :j", j=job_id)
    for table in ("job_media", "job_positions", "job_revisions"):
        await execute(s, f"DELETE FROM {table} WHERE job_id = :j", j=job_id)  # noqa: S608  fixed table names
    await execute(s, "DELETE FROM jobs WHERE id = :j AND status = 'DRAFT'", j=job_id)


async def cancel_job(sm: SM, owner_id: uuid.UUID, job_id: uuid.UUID, reason: str | None) -> dict:
    """Cancel a job that is not finished; open offers and live hires end too (API §16.7)."""
    async with sm() as s, s.begin():
        job = await _owned(s, job_id, owner_id, lock=True)
        if job["status"] in FINAL:
            raise Conflict("INVALID_STATE", fields={"status": job["status"]})
        if job["status"] == "DRAFT":  # nobody ever saw it, so there is nothing to keep
            await _delete_draft(s, job_id)
            return {"id": job_id, "status": "DELETED"}
        if await fetch_one(
            s, "SELECT 1 FROM assignments WHERE job_id = :j AND status = 'COMPLETION_PENDING' LIMIT 1", j=job_id
        ):
            raise Conflict("WORK_AWAITING_CONFIRMATION")  # finished work is confirmed or reported, not cancelled
        await execute(
            s,
            "UPDATE jobs SET status = 'CANCELLED', cancel_reason = :r, "
            "dispatch_status = CASE WHEN demand_type = 'INSTANT' THEN 'CANCELLED' END, "
            "version = version + 1, updated_at = now() WHERE id = :id",
            r=reason,
            id=job_id,
        )
        await hiring_public.on_job_cancelled(s, job_id)
        return await _owner_detail(s, await _job(s, job_id))


async def get_job(sm: SM, user_id: uuid.UUID, job_id: uuid.UUID) -> dict:
    """Owner: everything. Others: only open jobs, without the address unless they are hired on it."""
    async with sm() as s:
        job = await _job(s, job_id)
        if job is None:
            raise NotFound("NOT_FOUND")
        if job["owner_id"] == user_id:
            return await _owner_detail(s, job)
        hired = await fetch_one(
            s,
            "SELECT 1 FROM assignments WHERE job_id = :j AND worker_user_id = :u AND status <> 'CANCELLED'",
            j=job_id,
            u=user_id,
        )
        applied = await fetch_all(
            s,
            "SELECT id, position_id, status FROM applications WHERE job_id = :j AND worker_user_id = :u "
            "ORDER BY created_at DESC",
            j=job_id,
            u=user_id,
        )
        if not hired and not applied:
            if job["status"] not in ("OPEN", "PARTIALLY_FILLED"):
                raise NotFound("NOT_FOUND")
            if await safety_public.is_blocked_between(s, user_id, job["owner_id"]):
                raise NotFound("NOT_FOUND")
        if not hired:
            job.pop("address_line")
        out = await _owner_detail(s, job)
        out["my_applications"] = applied
        out["hirer"] = await _hirer_card(s, job["owner_id"])
        away = await fetch_one(
            s,
            "SELECT ROUND((ST_Distance(wp.base_location, j.location) / 1000.0)::numeric, 1) AS km "
            "FROM worker_profiles wp, jobs j WHERE wp.user_id = :u AND j.id = :j",
            u=user_id,
            j=job_id,
        )
        out["distance_km"] = away["km"] if away else None
        return out


async def _hirer_card(s: AsyncSession, owner_id: uuid.UUID) -> dict:
    """What a worker may know about a hirer before being hired: first name, rating, track record."""
    row = await fetch_one(
        s,
        "SELECT dp.display_name, dp.account_kind, u.created_at AS member_since, ra.average_score, "
        "COALESCE(ra.published_review_count, 0) AS review_count, "
        "(SELECT count(*) FROM assignments a WHERE a.demand_user_id = u.id AND a.status = 'COMPLETED') AS jobs_done "
        "FROM users u LEFT JOIN demand_profiles dp ON dp.user_id = u.id "
        "LEFT JOIN reputation_aggregates ra ON ra.user_id = u.id AND ra.as_role = 'DEMAND' WHERE u.id = :u",
        u=owner_id,
    )
    assert row is not None  # jobs.owner_id references users
    return {
        "user_id": owner_id,
        "first_name": (row["display_name"] or "").split(" ")[0] or None,
        "account_kind": row["account_kind"],
        "member_since": row["member_since"],
        "rating": float(row["average_score"]) if row["average_score"] is not None else None,
        "review_count": row["review_count"],
        "jobs_done": row["jobs_done"],
    }


async def list_my_jobs(sm: SM, owner_id: uuid.UUID) -> list[dict]:
    """The hirer's jobs, newest first, with positions."""
    async with sm() as s:
        jobs = await fetch_all(
            s,
            f"SELECT {JOB_COLUMNS} FROM jobs j JOIN localities l ON l.id = j.locality_id "  # noqa: S608
            "LEFT JOIN job_revisions r ON r.id = j.current_revision_id WHERE j.owner_id = :o "
            "ORDER BY j.created_at DESC LIMIT 100",
            o=owner_id,
        )
        positions = await _positions_for_jobs(s, [j["id"] for j in jobs])
        for j in jobs:
            j["positions"] = positions[j["id"]]
        return jobs


async def job_feed(sm: SM, worker_user_id: uuid.UUID) -> list[dict]:
    """Open PROJECT/EMPLOYMENT positions in the worker's trades, inside the worker's service radius.

    INSTANT jobs are not listed: they reach workers only as dispatch offers.
    """
    async with sm() as s:
        return await fetch_all(
            s,
            "SELECT j.id AS job_id, j.title, j.demand_type, j.start_at, j.duration_days, j.employment_type, "  # noqa: S608
            "j.expires_at, r.content->>'description' AS description, "
            "split_part(COALESCE(dp.display_name, ''), ' ', 1) AS client_name, "
            "l.name_en AS locality_name, ROUND((ST_Distance(wp.base_location, j.location) / 1000.0)::numeric, 1) "
            "AS distance_km, p.id AS position_id, p.trade_code, t.label_en AS trade_label, p.openings, "
            "p.filled_count, p.pay_paise, p.pay_unit, p.pay_negotiable, "
            "(SELECT a.status FROM applications a WHERE a.position_id = p.id AND a.worker_user_id = wp.user_id "
            " ORDER BY a.created_at DESC LIMIT 1) AS my_application_status "
            "FROM worker_profiles wp "
            "JOIN worker_trades wt ON wt.worker_id = wp.id "
            "JOIN job_positions p ON p.trade_code = wt.trade_code AND p.status IN ('OPEN','PARTIALLY_FILLED') "
            "JOIN jobs j ON j.id = p.job_id AND j.status IN ('OPEN','PARTIALLY_FILLED') AND j.demand_type <> 'INSTANT' "
            "JOIN localities l ON l.id = j.locality_id "
            "JOIN trades t ON t.code = p.trade_code "
            "LEFT JOIN job_revisions r ON r.id = j.current_revision_id "
            "LEFT JOIN demand_profiles dp ON dp.user_id = j.owner_id "
            "WHERE wp.user_id = :u AND j.owner_id <> :u AND j.expires_at > now() "
            f"AND {safety_public.not_blocked_sql('j.owner_id')} "
            "AND ST_DWithin(wp.base_location, j.location, LEAST(j.search_radius_km, wp.service_radius_km) * 1000) "
            "ORDER BY distance_km, j.published_at DESC LIMIT 100",
            u=worker_user_id,
        )


# ============================================================ mobile MVP: repost + on-duty feed


async def repost_job(sm: SM, owner_id: uuid.UUID, job_id: uuid.UUID) -> dict:
    """Clone a finished job (COMPLETED/CANCELLED/EXPIRED) into a new DRAFT (API §16.8-style).

    Carries over the kind of job, trade, issue_category, checklist, locality, description, photos, terms
    and the location; the client publishes the clone (subject to the 5/day limit). reposted_from_id
    links back. A start date that has passed moves to tomorrow, because the old one makes no sense.
    """
    async with sm() as s, s.begin():
        await _enforce_daily_limit(s, owner_id)
        src = await _owned(s, job_id, owner_id, lock=True)
        if src["status"] not in REPOSTABLE:
            raise Conflict("INVALID_STATE", fields={"status": src["status"]})
        rev = await fetch_one(s, "SELECT content FROM job_revisions WHERE id = :r", r=src["current_revision_id"])
        content = dict(rev["content"]) if rev else {}

        new_id_, new_rev = new_id(), new_id()
        await execute(
            s,
            "INSERT INTO jobs (id, owner_id, demand_type, title, locality_id, location, display_location, "
            "address_line, search_radius_km, arrive_within_min, issue_category, checklist, "
            "before_photo_media_id, reposted_from_id, duration_days, employment_type, start_at, end_at) "
            "SELECT :id, owner_id, demand_type, title, locality_id, location, display_location, address_line, "
            "search_radius_km, arrive_within_min, issue_category, checklist, before_photo_media_id, id, "
            "duration_days, employment_type, x.start_at, x.start_at + duration_days * interval '1 day' "
            "FROM jobs CROSS JOIN LATERAL (SELECT CASE WHEN demand_type = 'INSTANT' THEN now() "
            "  WHEN jobs.start_at IS NULL THEN NULL "
            "  ELSE GREATEST(jobs.start_at, now() + interval '1 day') END AS start_at) x WHERE id = :src",
            id=new_id_,
            src=job_id,
        )
        for p in await fetch_all(s, "SELECT * FROM job_positions WHERE job_id = :j", j=job_id):
            await execute(
                s,
                "INSERT INTO job_positions (id, job_id, trade_code, required_skills, openings, "
                "min_experience_years, pay_paise, pay_unit, pay_negotiable, benefits) "
                "VALUES (:id, :job, :trade, :skills, :open, :minexp, :pay, :unit, :neg, CAST(:ben AS jsonb))",
                id=new_id(),
                job=new_id_,
                trade=p["trade_code"],
                skills=p["required_skills"],
                open=p["openings"],
                minexp=p["min_experience_years"],
                pay=p["pay_paise"],
                unit=p["pay_unit"],
                neg=p["pay_negotiable"],
                ben=json.dumps(p["benefits"]),
            )
        await execute(
            s,
            "INSERT INTO job_revisions (id, job_id, revision_no, content, is_material_change, created_by) "
            "VALUES (:id, :job, 1, CAST(:c AS jsonb), true, :by)",
            id=new_rev,
            job=new_id_,
            c=json.dumps(content),
            by=owner_id,
        )
        await execute(s, "UPDATE jobs SET current_revision_id = :r WHERE id = :j", r=new_rev, j=new_id_)
        for m in await fetch_all(s, "SELECT media_id, sort_order FROM job_media WHERE job_id = :j", j=job_id):
            await execute(
                s,
                "INSERT INTO job_media (job_id, media_id, sort_order) VALUES (:j, :m, :o) ON CONFLICT DO NOTHING",
                j=new_id_,
                m=m["media_id"],
                o=m["sort_order"],
            )
        return await _owner_detail(s, await _job(s, new_id_))


async def nearby_instant_feed(
    sm: SM, worker_user_id: uuid.UUID, lat: float | None = None, lng: float | None = None
) -> list[dict]:
    """The on-duty worker's live feed: OPEN INSTANT jobs in their trades, inside their service radius.

    Distance is measured from the phone's live point (lat/lng) when given, else from the profile's base.

    Privacy: the exact client location is never sent - display_location is snapped to ~500 m, and
    the feed shows locality + approximate distance only.
    """
    here = (
        "ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography"
        if lat is not None and lng is not None
        else "wp.base_location"
    )
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT j.id AS job_id, j.title, j.issue_category, j.checklist, j.arrive_within_min, "  # noqa: S608  only fixed fragments
            "j.before_photo_media_id, r.content->>'description' AS description, j.expires_at, "
            "l.name_en AS locality_name, l.city, "
            "ST_Y(j.display_location::geometry) AS lat, ST_X(j.display_location::geometry) AS lng, "
            f"ROUND((ST_Distance({here}, j.location) / 1000.0)::numeric, 1) AS distance_km, "
            "p.id AS position_id, p.trade_code, t.label_en AS trade_label, "
            "p.pay_paise, p.pay_unit, p.pay_negotiable, "
            "dp.display_name AS client_name, COALESCE(ra.smoothed_score, 4.0) AS client_rating "
            "FROM worker_profiles wp "
            "JOIN worker_trades wt ON wt.worker_id = wp.id "
            "JOIN job_positions p ON p.trade_code = wt.trade_code AND p.status IN ('OPEN','PARTIALLY_FILLED') "
            "JOIN jobs j ON j.id = p.job_id AND j.status IN ('OPEN','PARTIALLY_FILLED') "
            "AND j.demand_type = 'INSTANT' "
            "JOIN trades t ON t.code = p.trade_code "
            "JOIN localities l ON l.id = j.locality_id "
            "LEFT JOIN job_revisions r ON r.id = j.current_revision_id "
            "LEFT JOIN demand_profiles dp ON dp.user_id = j.owner_id "
            "LEFT JOIN reputation_aggregates ra ON ra.user_id = j.owner_id AND ra.as_role = 'DEMAND' "
            "WHERE wp.user_id = :u AND j.owner_id <> :u AND j.expires_at > now() "
            f"AND {safety_public.not_blocked_sql('j.owner_id')} "
            f"AND ST_DWithin({here}, j.location, COALESCE(wp.service_radius_km, 15) * 1000) "
            "AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.job_id = j.id "
            "                AND a.worker_user_id = :u AND a.status <> 'CANCELLED') "
            "ORDER BY distance_km, j.published_at DESC LIMIT 50",
            u=worker_user_id,
            **({"lat": lat, "lng": lng} if lat is not None and lng is not None else {}),
        )
    urls = None
    for it in items:
        it["client_rating"] = float(it["client_rating"]) if it["client_rating"] is not None else None
        it["client_name"] = (it["client_name"] or "").split(" ")[0] or None  # first name only
        if it.get("before_photo_media_id"):
            if urls is None:
                async with sm() as s:
                    urls = await media_public.signed_urls(
                        s, [i["before_photo_media_id"] for i in items if i.get("before_photo_media_id")]
                    )
            it["before_photo_url"] = urls.get(it["before_photo_media_id"], "")
        else:
            it["before_photo_url"] = None
    return items
