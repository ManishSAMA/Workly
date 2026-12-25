"""Admin routes: GET /admin/jobs and /admin/jobs/{id}, every job with its owner and fill state (support and moderation)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.errors import NotFound
from app.infra.db.sql import fetch_all, fetch_one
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


@router.get("/jobs/{job_id}")
async def job_detail(
    job_id: uuid.UUID, sm: SM, _: Annotated[Admin, Depends(require_roles("SUPPORT", "MODERATOR"))]
) -> dict:
    """One job with its positions, hires, offers and reports. No street address: support never needs it."""
    async with sm() as s:
        job = await fetch_one(
            s,
            "SELECT j.id, j.title, j.demand_type, j.status, j.dispatch_status, j.cancel_reason, j.created_at, "
            "j.published_at, j.expires_at, j.start_at, j.owner_id, u.display_name AS owner_name, "
            "l.name_en AS locality_name, r.content->>'description' AS description FROM jobs j "
            "JOIN users u ON u.id = j.owner_id LEFT JOIN localities l ON l.id = j.locality_id "
            "LEFT JOIN job_revisions r ON r.id = j.current_revision_id WHERE j.id = :j",
            j=job_id,
        )
        if job is None:
            raise NotFound("NOT_FOUND")
        job["positions"] = await fetch_all(
            s,
            "SELECT id, trade_code, openings, filled_count, pay_paise, pay_unit, status FROM job_positions WHERE job_id = :j",
            j=job_id,
        )
        job["assignments"] = await fetch_all(
            s,
            "SELECT a.id, a.status, a.origin, a.created_at, a.completed_at, a.cancel_reason, a.worker_user_id, "
            "u.display_name AS worker_name FROM assignments a JOIN users u ON u.id = a.worker_user_id "
            "WHERE a.job_id = :j ORDER BY a.created_at",
            j=job_id,
        )
        job["offers"] = await fetch_all(
            s, "SELECT status, count(*) AS n FROM offers WHERE job_id = :j GROUP BY status ORDER BY status", j=job_id
        )
        job["reports"] = await fetch_all(
            s,
            "SELECT id, category, status, created_at FROM reports WHERE target_type = 'JOB' AND target_id = :j "
            "ORDER BY created_at DESC",
            j=job_id,
        )
    return job
