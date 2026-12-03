"""Public interface of the reviews module: the ONLY names other modules may import (SAD §9.5).

MVP review model: one overall score (1–5) and an optional comment, in both directions
(hirer reviews worker, worker reviews hirer). Reviews publish at once.
"""

import uuid
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.ids import new_id
from app.infra.db.sql import execute, fetch_one


async def open_review_rights(session: AsyncSession, assignment_id: uuid.UUID) -> None:
    """Give both parties of a completed assignment the right to review the other (7-day window)."""
    a = await fetch_one(
        session, "SELECT worker_user_id, demand_user_id FROM assignments WHERE id = :id", id=assignment_id
    )
    for reviewer, subject, direction in (
        (a["demand_user_id"], a["worker_user_id"], "DEMAND_REVIEWS_WORKER"),
        (a["worker_user_id"], a["demand_user_id"], "WORKER_REVIEWS_DEMAND"),
    ):
        await execute(
            session,
            "INSERT INTO review_rights (id, assignment_id, reviewer_id, subject_id, direction, window_closes_at) "
            "VALUES (:id, :a, :r, :s, :d, now() + :w) ON CONFLICT (assignment_id, reviewer_id) DO NOTHING",
            id=new_id(),
            a=assignment_id,
            r=reviewer,
            s=subject,
            d=direction,
            w=timedelta(days=settings.review_window_days),
        )


async def review_state(session: AsyncSession, assignment_id: uuid.UUID, user_id: uuid.UUID) -> dict | None:
    """For the assignment screen: can the caller review, and what did they write."""
    row = await fetch_one(
        session,
        "SELECT rr.window_closes_at, r.overall_score, r.comment FROM review_rights rr "
        "LEFT JOIN reviews r ON r.review_right_id = rr.id WHERE rr.assignment_id = :a AND rr.reviewer_id = :u",
        a=assignment_id,
        u=user_id,
    )
    if row is None:
        return None
    return {
        "can_review": row["overall_score"] is None,
        "window_closes_at": row["window_closes_at"],
        "my_score": row["overall_score"],
        "my_comment": row["comment"],
    }
