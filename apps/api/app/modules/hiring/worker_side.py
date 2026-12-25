"""What a worker does and sees before being hired: offer detail, their applications, withdrawing.
Also the hirer's "not this time" on an application, which is the other end of the same row."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.media import public as media_public
from app.modules.notifications import public as notify

type SM = async_sessionmaker[AsyncSession]

OPEN_APPLICATION = ("SUBMITTED", "SHORTLISTED")


async def get_offer(sm: SM, worker_id: uuid.UUID, offer_id: uuid.UUID) -> dict:
    """One offer with everything needed to decide: the work, the pay, the hirer's rating, photos.

    No street address: like the feeds it shows the locality, a point snapped to ~500 m and the
    distance. The address appears on the assignment once the worker accepts.
    """
    async with sm() as s, s.begin():
        await execute(
            s,
            "UPDATE offers SET status = 'EXPIRED' WHERE id = :id AND worker_user_id = :w AND status = 'SENT' "
            "AND expires_at <= now()",
            id=offer_id,
            w=worker_id,
        )
        row = await fetch_one(
            s,
            "SELECT o.id, o.status, o.cancel_reason, o.expires_at, o.created_at, "
            "o.dispatch_round_id IS NOT NULL AS via_dispatch, j.id AS job_id, j.owner_id AS hirer_user_id, j.title, "
            "j.demand_type, j.start_at, j.duration_days, j.employment_type, j.arrive_within_min, j.issue_category, "
            "j.checklist, j.before_photo_media_id, r.content->>'description' AS description, "
            "l.name_en AS locality_name, l.city, ST_Y(j.display_location::geometry) AS lat, "
            "ST_X(j.display_location::geometry) AS lng, "
            "ROUND((ST_Distance(wp.base_location, j.location) / 1000.0)::numeric, 1) AS distance_km, "
            "p.trade_code, p.required_skills, p.pay_paise, p.pay_unit, p.pay_negotiable, p.benefits, "
            "split_part(COALESCE(dp.display_name, ''), ' ', 1) AS hirer_name, "
            "ra.smoothed_score AS hirer_rating, COALESCE(ra.published_review_count, 0) AS hirer_review_count, "
            "(SELECT a.id FROM assignments a WHERE a.offer_id = o.id) AS assignment_id "
            "FROM offers o JOIN jobs j ON j.id = o.job_id JOIN job_positions p ON p.id = o.position_id "
            "JOIN localities l ON l.id = j.locality_id "
            "LEFT JOIN job_revisions r ON r.id = j.current_revision_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = o.worker_user_id "
            "LEFT JOIN demand_profiles dp ON dp.user_id = j.owner_id "
            "LEFT JOIN reputation_aggregates ra ON ra.user_id = j.owner_id AND ra.as_role = 'DEMAND' "
            "WHERE o.id = :id AND o.worker_user_id = :w",
            id=offer_id,
            w=worker_id,
        )
        if row is None:
            raise NotFound("NOT_FOUND")
        media = await fetch_all(
            s, "SELECT media_id FROM job_media WHERE job_id = :j ORDER BY sort_order", j=row["job_id"]
        )
        ids = [m["media_id"] for m in media]
        before = row.pop("before_photo_media_id")
        if before and before not in ids:
            ids.insert(0, before)
        urls = await media_public.signed_urls(s, ids)
    row["photos"] = [{"media_id": i, "url": urls.get(i, "")} for i in ids]
    row["hirer_rating"] = float(row["hirer_rating"]) if row["hirer_rating"] is not None else None
    return row


async def list_my_applications(sm: SM, worker_id: uuid.UUID) -> list[dict]:
    """The worker's applications, newest first, with the job and what happened to each."""
    async with sm() as s:
        return await fetch_all(
            s,
            "SELECT a.id, a.status, a.message, a.created_at, a.updated_at, j.id AS job_id, j.title, j.demand_type, "
            "j.status AS job_status, j.start_at, l.name_en AS locality_name, p.trade_code, p.pay_paise, p.pay_unit, "
            "(SELECT x.id FROM assignments x WHERE x.application_id = a.id) AS assignment_id "
            "FROM applications a JOIN jobs j ON j.id = a.job_id JOIN job_positions p ON p.id = a.position_id "
            "JOIN localities l ON l.id = j.locality_id WHERE a.worker_user_id = :w "
            "ORDER BY a.created_at DESC LIMIT 100",
            w=worker_id,
        )


async def _close(s: AsyncSession, application_id: uuid.UUID, current: str, new: str) -> None:
    if current not in OPEN_APPLICATION:
        raise Conflict("INVALID_STATE", fields={"status": current})
    await execute(
        s,
        "UPDATE applications SET status = :st, version = version + 1, updated_at = now() WHERE id = :id",
        st=new,
        id=application_id,
    )


async def withdraw_application(sm: SM, worker_id: uuid.UUID, application_id: uuid.UUID) -> dict:
    """The worker takes an open application back. They may apply again while the job is open."""
    async with sm() as s, s.begin():
        app = await fetch_one(
            s,
            "SELECT status FROM applications WHERE id = :id AND worker_user_id = :w FOR UPDATE",
            id=application_id,
            w=worker_id,
        )
        if app is None:
            raise NotFound("NOT_FOUND")
        await _close(s, application_id, app["status"], "WITHDRAWN")
    return {"application_id": application_id, "status": "WITHDRAWN"}


async def reject_application(sm: SM, owner_id: uuid.UUID, application_id: uuid.UUID) -> dict:
    """The hirer turns an application down; the worker is told, so they stop waiting."""
    async with sm() as s, s.begin():
        app = await fetch_one(
            s,
            "SELECT a.status, a.worker_user_id, a.job_id, j.title FROM applications a JOIN jobs j ON j.id = a.job_id "
            "WHERE a.id = :id AND j.owner_id = :o FOR UPDATE OF a",
            id=application_id,
            o=owner_id,
        )
        if app is None:
            raise NotFound("NOT_FOUND")
        await _close(s, application_id, app["status"], "REJECTED")
        await notify.notify(
            s,
            app["worker_user_id"],
            "APPLICATION_REJECTED",
            f"'{app['title']}' went with someone else",
            job_id=app["job_id"],
            application_id=application_id,
        )
    return {"application_id": application_id, "status": "REJECTED"}
