"""Use cases for safety: blocking people and reporting problems (API §21).

Blocking is silent. The other person is never told, and a block works in both directions: neither
side sees the other's jobs or profile, and no offer, application or hire can happen between them.
A hire that is already running is not touched, so nobody can escape an agreed job by blocking.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.ids import new_id
from app.core.ratelimit import enforce
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.safety.schemas import ReportIn

type SM = async_sessionmaker[AsyncSession]

# Reports where somebody may be in danger right now go to the top of the queue.
PRIORITY = {"UNSAFE_CONDITIONS": 2, "HARASSMENT": 2, "FRAUD": 1, "NON_PAYMENT": 1, "COMPLETION_DISPUTE": 1}


async def block(sm: SM, me: uuid.UUID, other: uuid.UUID) -> None:
    """Block someone and end every open offer or application between the two."""
    if other == me:
        raise ValidationFailed("VALIDATION_FAILED", fields={"user_id": "SELF"})
    async with sm() as s, s.begin():
        if await fetch_one(s, "SELECT 1 FROM users WHERE id = :u AND status <> 'DELETED'", u=other) is None:
            raise NotFound("NOT_FOUND")
        await execute(
            s,
            "INSERT INTO blocks (blocker_id, blocked_id) VALUES (:me, :other) ON CONFLICT DO NOTHING",
            me=me,
            other=other,
        )
        pair = (
            "FROM jobs j WHERE x.job_id = j.id AND "
            "((x.worker_user_id = :me AND j.owner_id = :other) OR (x.worker_user_id = :other AND j.owner_id = :me))"
        )
        await execute(
            s,
            "UPDATE offers x SET status = 'CANCELLED', cancel_reason = 'UNAVAILABLE', responded_at = now() "  # noqa: S608
            f"{pair} AND x.status = 'SENT'",
            me=me,
            other=other,
        )
        await execute(
            s,
            "UPDATE applications x SET status = 'WITHDRAWN', updated_at = now(), version = x.version + 1 "  # noqa: S608
            f"{pair} AND x.status IN ('SUBMITTED','SHORTLISTED')",
            me=me,
            other=other,
        )


async def unblock(sm: SM, me: uuid.UUID, other: uuid.UUID) -> None:
    async with sm() as s, s.begin():
        if not await execute(s, "DELETE FROM blocks WHERE blocker_id = :me AND blocked_id = :o", me=me, o=other):
            raise NotFound("NOT_FOUND")


async def list_blocks(sm: SM, me: uuid.UUID) -> list[dict]:
    """People the caller blocked (never who blocked the caller)."""
    async with sm() as s:
        return await fetch_all(
            s,
            "SELECT b.blocked_id AS user_id, "
            "COALESCE(wp.display_name, dp.display_name, u.display_name) AS display_name, b.created_at "
            "FROM blocks b JOIN users u ON u.id = b.blocked_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = u.id LEFT JOIN demand_profiles dp ON dp.user_id = u.id "
            "WHERE b.blocker_id = :me ORDER BY b.created_at DESC",
            me=me,
        )


async def _subject_of(s: AsyncSession, me: uuid.UUID, body: ReportIn) -> uuid.UUID:
    """Whose behaviour the report is about. 404 when the caller could not have seen the target."""
    queries = {
        "USER": "SELECT id AS subject FROM users WHERE id = :t AND status <> 'DELETED'",
        "JOB": "SELECT owner_id AS subject FROM jobs WHERE id = :t AND status <> 'DRAFT'",
        # Only the two people on a hire may report it, and the report is about the other one.
        "ASSIGNMENT": "SELECT CASE WHEN worker_user_id = :me THEN demand_user_id ELSE worker_user_id END AS subject "
        "FROM assignments WHERE id = :t AND :me IN (worker_user_id, demand_user_id)",
        "REVIEW": "SELECT reviewer_id AS subject FROM reviews WHERE id = :t AND status = 'PUBLISHED'",
        "REVIEW_RESPONSE": "SELECT author_id AS subject FROM review_responses WHERE review_id = :t "
        "AND status = 'PUBLISHED'",
    }
    params = {"t": body.target_id} | ({"me": me} if body.target_type == "ASSIGNMENT" else {})
    row = await fetch_one(s, queries[body.target_type], **params)
    if row is None:
        raise NotFound("NOT_FOUND")
    return row["subject"]


async def create_report(sm: SM, me: uuid.UUID, body: ReportIn) -> dict:
    """File a report for the moderators.

    Raises:
        RateLimited: more than 10 reports in a day.
        NotFound: the target does not exist or is not visible to the caller.
        ValidationFailed: reporting yourself.
        Conflict(ALREADY_REPORTED): an open report of the same thing by the same person exists.
    """
    await enforce(sm, "report_create", str(me))
    async with sm() as s, s.begin():
        subject = await _subject_of(s, me, body)
        if subject == me:
            raise ValidationFailed("VALIDATION_FAILED", fields={"target_id": "SELF"})
        if await fetch_one(
            s,
            "SELECT 1 FROM reports WHERE reporter_id = :me AND target_type = :tt AND target_id = :t "
            "AND status IN ('OPEN','ASSIGNED','AWAITING_INFO')",
            me=me,
            tt=body.target_type,
            t=body.target_id,
        ):
            raise Conflict("ALREADY_REPORTED")
        report_id = new_id()
        await execute(
            s,
            "INSERT INTO reports (id, reporter_id, target_type, target_id, subject_user_id, category, description, "
            "priority) VALUES (:id, :me, :tt, :t, :sub, :cat, :d, :p)",
            id=report_id,
            me=me,
            tt=body.target_type,
            t=body.target_id,
            sub=subject,
            cat=body.category,
            d=body.description,
            p=PRIORITY.get(body.category, 0),
        )
    return {"id": report_id, "status": "OPEN"}


MY_REPORT_SQL = (
    "SELECT r.id, r.target_type, r.target_id, r.category, r.description, r.status, r.outcome, r.outcome_reason, "
    "r.created_at, r.resolved_at FROM reports r WHERE r.reporter_id = :me"
)


async def list_my_reports(sm: SM, me: uuid.UUID) -> list[dict]:
    async with sm() as s:
        return await fetch_all(s, MY_REPORT_SQL + " ORDER BY r.created_at DESC LIMIT 100", me=me)


async def get_my_report(sm: SM, me: uuid.UUID, report_id: uuid.UUID) -> dict:
    async with sm() as s:
        row = await fetch_one(s, MY_REPORT_SQL + " AND r.id = :id", me=me, id=report_id)
    if row is None:
        raise NotFound("NOT_FOUND")
    return row
