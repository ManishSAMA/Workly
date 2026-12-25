"""HTTP routes for reviews (API §19, MVP: one overall score per review)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.ids import new_id
from app.core.ratelimit import enforce
from app.core.schemas import StrictModel
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.identity.deps import Principal, current_principal
from app.modules.notifications import public as notify
from app.modules.reviews import service
from app.modules.reviews.public import refresh_reputation

router = APIRouter(tags=["reviews"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]


# Optional sub-scores per direction (stored in review_scores; overall_score stays the headline).
DIMENSIONS = {
    "DEMAND_REVIEWS_WORKER": {"quality", "punctuality", "behaviour"},
    "WORKER_REVIEWS_DEMAND": {"paid_on_time", "fair_treatment", "behaviour", "workplace_safety"},
}


class ReviewIn(StrictModel):
    overall_score: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)
    scores: dict[str, Annotated[int, Field(ge=1, le=5)]] | None = None


class ResponseIn(StrictModel):
    body: str = Field(min_length=1, max_length=300)


@router.put("/assignments/{assignment_id}/review", status_code=201)
async def submit_review(assignment_id: uuid.UUID, body: ReviewIn, sm: SM, me: Caller) -> dict:
    """Review the other party of a completed assignment, once, within 7 days of completion."""
    await enforce(sm, "review_submit", str(me.user_id))
    async with sm() as s, s.begin():
        right = await fetch_one(
            s,
            "SELECT * FROM review_rights WHERE assignment_id = :a AND reviewer_id = :u FOR UPDATE",
            a=assignment_id,
            u=me.user_id,
        )
        if right is None:
            raise NotFound("NOT_FOUND")
        unknown = set(body.scores or {}) - DIMENSIONS[right["direction"]]
        if unknown:
            raise ValidationFailed("VALIDATION_FAILED", fields={f"scores.{k}": "UNKNOWN_DIMENSION" for k in unknown})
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
        for dimension, score in (body.scores or {}).items():
            await execute(
                s,
                "INSERT INTO review_scores (review_id, dimension, score) VALUES (:r, :d, :s)",
                r=review_id,
                d=dimension,
                s=score,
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
    return {
        "review_id": review_id,
        "overall_score": body.overall_score,
        "comment": body.comment,
        "scores": body.scores or {},
    }


@router.get("/me/reviews")
async def my_reviews(sm: SM, me: Caller) -> dict:
    """Reviews the caller still has to write, received and gave."""
    return await service.my_reviews(sm, me.user_id)


@router.post("/reviews/{review_id}/response", status_code=201)
async def respond(review_id: uuid.UUID, body: ResponseIn, sm: SM, me: Caller) -> dict:
    """Answer a review about yourself, once, in public."""
    return await service.respond(sm, me.user_id, review_id, body.body)


@router.get("/users/{user_id}/reviews")
async def user_reviews(user_id: uuid.UUID, sm: SM, _: Caller) -> dict:
    """Published reviews about a user and their reputation as worker and as hirer."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT r.id, r.direction, r.overall_score, r.comment, r.published_at, rs.body AS response, "
            "COALESCE(dp.display_name, wp.display_name) AS reviewer_name FROM reviews r "
            "LEFT JOIN review_responses rs ON rs.review_id = r.id AND rs.status = 'PUBLISHED' "
            "LEFT JOIN demand_profiles dp ON dp.user_id = r.reviewer_id AND r.direction = 'DEMAND_REVIEWS_WORKER' "
            "LEFT JOIN worker_profiles wp ON wp.user_id = r.reviewer_id AND r.direction = 'WORKER_REVIEWS_DEMAND' "
            "WHERE r.subject_id = :u AND r.status = 'PUBLISHED' ORDER BY r.published_at DESC LIMIT 50",
            u=user_id,
        )
        reputation = await fetch_all(
            s,
            "SELECT as_role, published_review_count, average_score, smoothed_score, completed_assignments, "
            "dimension_averages "
            "FROM reputation_aggregates WHERE user_id = :u",
            u=user_id,
        )
    return {"items": items, "reputation": reputation}
