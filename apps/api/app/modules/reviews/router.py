"""HTTP routes for reviews (API §19, MVP: one overall score per review)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound
from app.core.ids import new_id
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.identity.deps import Principal, current_principal
from app.modules.notifications import public as notify
from app.modules.reviews.reputation import smoothed

router = APIRouter(tags=["reviews"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]


class ReviewIn(StrictModel):
    overall_score: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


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


@router.put("/assignments/{assignment_id}/review", status_code=201)
async def submit_review(assignment_id: uuid.UUID, body: ReviewIn, sm: SM, me: Caller) -> dict:
    """Review the other party of a completed assignment, once, within 7 days of completion."""
    async with sm() as s, s.begin():
        right = await fetch_one(
            s,
            "SELECT * FROM review_rights WHERE assignment_id = :a AND reviewer_id = :u FOR UPDATE",
            a=assignment_id,
            u=me.user_id,
        )
        if right is None:
            raise NotFound("NOT_FOUND")
        if await fetch_one(s, "SELECT 1 FROM reviews WHERE review_right_id = :r", r=right["id"]):
            raise Conflict("ALREADY_REVIEWED")
        if await fetch_one(s, "SELECT 1 FROM review_rights WHERE id = :r AND window_closes_at < now()", r=right["id"]):
            raise Conflict("REVIEW_WINDOW_CLOSED")
        review_id = new_id()
        await execute(
            s,
            "INSERT INTO reviews (id, review_right_id, assignment_id, reviewer_id, subject_id, direction, overall_score, "
            "comment, status, published_at) VALUES (:id, :rr, :a, :me, :sub, :d, :score, :c, 'PUBLISHED', now())",
            id=review_id,
            rr=right["id"],
            a=assignment_id,
            me=me.user_id,
            sub=right["subject_id"],
            d=right["direction"],
            score=body.overall_score,
            c=body.comment,
        )
        role = "WORKER" if right["direction"] == "DEMAND_REVIEWS_WORKER" else "DEMAND"
        await refresh_reputation(s, right["subject_id"], role)
        await notify.notify(
            s,
            right["subject_id"],
            "REVIEW_RECEIVED",
            f"You received a {body.overall_score}-star review",
            assignment_id=assignment_id,
        )
    return {"review_id": review_id, "overall_score": body.overall_score, "comment": body.comment}


@router.get("/users/{user_id}/reviews")
async def user_reviews(user_id: uuid.UUID, sm: SM, _: Caller) -> dict:
    """Published reviews about a user and their reputation as worker and as hirer."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT r.id, r.direction, r.overall_score, r.comment, r.published_at, "
            "COALESCE(dp.display_name, wp.display_name) AS reviewer_name FROM reviews r "
            "LEFT JOIN demand_profiles dp ON dp.user_id = r.reviewer_id AND r.direction = 'DEMAND_REVIEWS_WORKER' "
            "LEFT JOIN worker_profiles wp ON wp.user_id = r.reviewer_id AND r.direction = 'WORKER_REVIEWS_DEMAND' "
            "WHERE r.subject_id = :u AND r.status = 'PUBLISHED' ORDER BY r.published_at DESC LIMIT 50",
            u=user_id,
        )
        reputation = await fetch_all(
            s,
            "SELECT as_role, published_review_count, average_score, smoothed_score, completed_assignments "
            "FROM reputation_aggregates WHERE user_id = :u",
            u=user_id,
        )
    return {"items": items, "reputation": reputation}
