"""Admin routes: GET /admin/jobs, every job with its owner and fill state (support and moderation)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.infra.db.sql import fetch_all
from app.modules.admin.service import SM, Admin, require_roles

router = APIRouter()


@router.get("/jobs")
async def list_jobs(
    sm: SM, _: Annotated[Admin, Depends(require_roles("SUPPORT", "MODERATOR", "ANALYST"))], status: str | None = None
) -> dict:
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT j.id, j.title, j.demand_type, j.status, j.created_at, l.name_en AS locality_name, "
            "u.display_name AS owner_name, j.owner_id, "
            "(SELECT sum(p.openings) FROM job_positions p WHERE p.job_id = j.id) AS openings, "
            "(SELECT sum(p.filled_count) FROM job_positions p WHERE p.job_id = j.id) AS filled "
            "FROM jobs j JOIN users u ON u.id = j.owner_id LEFT JOIN localities l ON l.id = j.locality_id "
            "WHERE (CAST(:st AS text) IS NULL OR j.status = :st) ORDER BY j.created_at DESC LIMIT 100",
            st=status or None,
        )
    return {"items": items}
