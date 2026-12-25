"""Admin routes: /admin/reviews, take a review or an answer down and put it back. Every write needs a
reason and leaves one audit_logs row (ADM-010)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFound
from app.core.schemas import StrictModel
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit
from app.modules.reviews import public as reviews_public

router = APIRouter()
Moderator = Annotated[Admin, Depends(require_roles("MODERATOR"))]


class ModerateIn(StrictModel):
    visible: bool
    reason: str = Field(min_length=5, max_length=300)


async def _set_review_status(s: AsyncSession, review_id: uuid.UUID, status: str) -> None:
    """Change what everybody sees, and rebuild the rating that the review counted towards."""
    review = await fetch_one(
        s,
        "UPDATE reviews SET status = :st WHERE id = :id RETURNING subject_id, direction",
        st=status,
        id=review_id,
    )
    if review is None:
        raise NotFound("NOT_FOUND")
    role = "WORKER" if review["direction"] == "DEMAND_REVIEWS_WORKER" else "DEMAND"
    await reviews_public.refresh_reputation(s, review["subject_id"], role)


async def remove_review(s: AsyncSession, review_id: uuid.UUID) -> None:
    await _set_review_status(s, review_id, "REMOVED")


async def remove_review_response(s: AsyncSession, review_id: uuid.UUID) -> None:
    await execute(
        s, "UPDATE review_responses SET status = 'REMOVED', updated_at = now() WHERE review_id = :r", r=review_id
    )


@router.get("/reviews")
async def list_reviews(
    sm: SM,
    _: Moderator,
    status: Literal["PUBLISHED", "REMOVED"] = "PUBLISHED",
    max_score: Annotated[int | None, Query(ge=1, le=5)] = None,
) -> dict:
    """Newest first. `max_score` narrows the list to low ratings, where trouble usually is."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT r.id, r.direction, r.overall_score, r.comment, r.status, r.published_at, r.subject_id, "
            "su.display_name AS subject_name, ru.display_name AS reviewer_name, rs.body AS response FROM reviews r "
            "JOIN users su ON su.id = r.subject_id JOIN users ru ON ru.id = r.reviewer_id "
            "LEFT JOIN review_responses rs ON rs.review_id = r.id AND rs.status = 'PUBLISHED' "
            "WHERE r.status = :st AND (CAST(:mx AS int) IS NULL OR r.overall_score <= :mx) "
            "ORDER BY r.published_at DESC LIMIT 100",
            st=status,
            mx=max_score,
        )
    return {"items": items}


@router.post("/reviews/{review_id}/moderate")
async def moderate(review_id: uuid.UUID, body: ModerateIn, sm: SM, admin: Moderator) -> dict:
    status = "PUBLISHED" if body.visible else "REMOVED"
    async with sm() as s, s.begin():
        await _set_review_status(s, review_id, status)
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action="review.restore" if body.visible else "review.remove",
            target_type="REVIEW",
            target_id=review_id,
            reason=body.reason,
        )
    return {"id": review_id, "status": status}
