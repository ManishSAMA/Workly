"""Admin routes: GET /admin/metrics/overview, live counts for the admin home (any admin role)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.infra.db.sql import fetch_one
from app.modules.admin.service import SM, Admin, require_roles

router = APIRouter()

OVERVIEW_SQL = """
SELECT
  (SELECT count(*) FROM users WHERE status <> 'DELETED')                                  AS users,
  (SELECT count(*) FROM worker_profiles WHERE publication_state = 'PUBLISHED')            AS published_workers,
  (SELECT count(*) FROM worker_availability WHERE available_now_until > now())            AS available_now,
  (SELECT count(*) FROM jobs WHERE status IN ('OPEN','PARTIALLY_FILLED'))                 AS open_jobs,
  (SELECT count(*) FROM jobs WHERE created_at > now() - interval '7 days')                AS jobs_7d,
  (SELECT count(*) FROM assignments WHERE status IN ('CONFIRMED','IN_PROGRESS'))          AS live_assignments,
  (SELECT count(*) FROM assignments WHERE status = 'COMPLETED')                           AS completed_assignments,
  (SELECT count(*) FROM offers WHERE status = 'ACCEPTED')                                 AS accepted_offers,
  (SELECT count(*) FROM offers WHERE status IN ('ACCEPTED','DECLINED','EXPIRED'))         AS answered_offers,
  (SELECT count(*) FROM reviews WHERE status = 'PUBLISHED')                               AS reviews,
  (SELECT round(avg(overall_score)::numeric, 2) FROM reviews WHERE status = 'PUBLISHED')  AS average_review,
  (SELECT count(*) FROM verification_records WHERE status = 'PENDING')                    AS pending_verifications,
  (SELECT count(*) FROM users WHERE status = 'SUSPENDED')                                 AS suspended_users
"""


@router.get("/metrics/overview")
async def overview(sm: SM, _: Annotated[Admin, Depends(require_roles())]) -> dict:
    async with sm() as s:
        row = await fetch_one(s, OVERVIEW_SQL)
    row["acceptance_rate"] = (
        round(row["accepted_offers"] / row["answered_offers"], 2) if row["answered_offers"] else None
    )
    row["average_review"] = float(row["average_review"]) if row["average_review"] is not None else None
    return row
