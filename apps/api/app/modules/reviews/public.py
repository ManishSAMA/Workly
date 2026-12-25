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
from app.modules.reviews.reputation import smoothed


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


async def refresh_reputation(s: AsyncSession, user_id: uuid.UUID, role: str) -> None:
    """Rebuild one row of reputation_aggregates from the published reviews (a projection, SAD §14.2)."""
    direction = "DEMAND_REVIEWS_WORKER" if role == "WORKER" else "WORKER_REVIEWS_DEMAND"
    agg = await fetch_one(
        s,
        "SELECT count(*) AS n, avg(overall_score)::float AS avg FROM reviews "
        "WHERE subject_id = :u AND direction = :d AND status = 'PUBLISHED'",
        u=user_id,
        d=direction,
    )
    done = await fetch_one(
        s,
        "SELECT count(*) AS n FROM assignments WHERE status = 'COMPLETED' AND "  # noqa: S608  only fixed SQL fragments are interpolated
        + ("worker_user_id" if role == "WORKER" else "demand_user_id")
        + " = :u",
        u=user_id,
    )
    await execute(
        s,
        "INSERT INTO reputation_aggregates (user_id, as_role, published_review_count, average_score, smoothed_score, "
        "completed_assignments, refreshed_at) VALUES (:u, :r, :n, :avg, :sm, :done, now()) "
        "ON CONFLICT (user_id, as_role) DO UPDATE SET published_review_count = EXCLUDED.published_review_count, "
        "average_score = EXCLUDED.average_score, smoothed_score = EXCLUDED.smoothed_score, "
        "completed_assignments = EXCLUDED.completed_assignments, refreshed_at = now()",
        u=user_id,
        r=role,
        n=agg["n"],
        avg=round(agg["avg"], 2) if agg["avg"] else None,
        sm=round(smoothed(agg["n"], agg["avg"]), 2),
        done=done["n"],
    )
    await execute(
        s,
        "UPDATE reputation_aggregates SET dimension_averages = COALESCE(("
        "  SELECT jsonb_object_agg(dimension, avg_score) FROM ("
        "    SELECT rs.dimension, round(avg(rs.score), 2)::float AS avg_score FROM review_scores rs "
        "    JOIN reviews r ON r.id = rs.review_id "
        "    WHERE r.subject_id = :u AND r.direction = :d AND r.status = 'PUBLISHED' GROUP BY rs.dimension) x"
        "), '{}'::jsonb) WHERE user_id = :u AND as_role = :r",
        u=user_id,
        d=direction,
        r=role,
    )
