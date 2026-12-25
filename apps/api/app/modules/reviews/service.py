"""Use cases for reviews beyond submitting one (router.py): "my reviews" and answering a review."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.notifications import public as notify

type SM = async_sessionmaker[AsyncSession]


async def my_reviews(sm: SM, me: uuid.UUID) -> dict:
    """Everything on the "My reviews" screen: still to write, received and given."""
    async with sm() as s:
        to_write = await fetch_all(
            s,
            "SELECT rr.assignment_id, rr.window_closes_at, j.title, "
            "COALESCE(wp.display_name, dp.display_name, u.display_name) AS other_name FROM review_rights rr "
            "JOIN assignments a ON a.id = rr.assignment_id JOIN jobs j ON j.id = a.job_id "
            "JOIN users u ON u.id = rr.subject_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = u.id AND rr.direction = 'DEMAND_REVIEWS_WORKER' "
            "LEFT JOIN demand_profiles dp ON dp.user_id = u.id AND rr.direction = 'WORKER_REVIEWS_DEMAND' "
            "WHERE rr.reviewer_id = :me AND rr.window_closes_at > now() "
            "AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.review_right_id = rr.id) ORDER BY rr.window_closes_at",
            me=me,
        )
        columns = (
            "SELECT r.id, r.assignment_id, r.direction, r.overall_score, r.comment, r.published_at, j.title, "
            "COALESCE(wp.display_name, dp.display_name, u.display_name) AS other_name, "
            "rs.body AS response, rs.created_at AS response_at FROM reviews r "
            "JOIN assignments a ON a.id = r.assignment_id JOIN jobs j ON j.id = a.job_id "
            "LEFT JOIN review_responses rs ON rs.review_id = r.id AND rs.status = 'PUBLISHED' "
        )
        received = await fetch_all(
            s,
            columns + "JOIN users u ON u.id = r.reviewer_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = u.id AND r.direction = 'WORKER_REVIEWS_DEMAND' "
            "LEFT JOIN demand_profiles dp ON dp.user_id = u.id AND r.direction = 'DEMAND_REVIEWS_WORKER' "
            "WHERE r.subject_id = :me AND r.status = 'PUBLISHED' ORDER BY r.published_at DESC LIMIT 100",
            me=me,
        )
        given = await fetch_all(
            s,
            columns + "JOIN users u ON u.id = r.subject_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = u.id AND r.direction = 'DEMAND_REVIEWS_WORKER' "
            "LEFT JOIN demand_profiles dp ON dp.user_id = u.id AND r.direction = 'WORKER_REVIEWS_DEMAND' "
            "WHERE r.reviewer_id = :me AND r.status = 'PUBLISHED' ORDER BY r.published_at DESC LIMIT 100",
            me=me,
        )
    return {"to_write": to_write, "received": received, "given": given}


async def respond(sm: SM, me: uuid.UUID, review_id: uuid.UUID, body: str) -> dict:
    """The person a review is about answers it, once and in public.

    Raises:
        NotFound: no published review about the caller with this id.
        Conflict(ALREADY_RESPONDED): there is an answer already.
    """
    async with sm() as s, s.begin():
        review = await fetch_one(
            s,
            "SELECT reviewer_id, assignment_id FROM reviews WHERE id = :r AND subject_id = :me "
            "AND status = 'PUBLISHED' FOR UPDATE",
            r=review_id,
            me=me,
        )
        if review is None:
            raise NotFound("NOT_FOUND")
        if await fetch_one(s, "SELECT 1 FROM review_responses WHERE review_id = :r", r=review_id):
            raise Conflict("ALREADY_RESPONDED")
        await execute(
            s,
            "INSERT INTO review_responses (review_id, author_id, body) VALUES (:r, :me, :b)",
            r=review_id,
            me=me,
            b=body,
        )
        await notify.notify(
            s,
            review["reviewer_id"],
            "REVIEW_RESPONSE",
            "Your review got an answer",
            body[:200],
            assignment_id=review["assignment_id"],
        )
    return {"review_id": review_id, "response": body}
