"""Admin routes: GET /admin/metrics/overview, live counts for the admin home (any admin role), and
GET /admin/metrics/trends, daily numbers and the hiring funnel (analysts)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.infra.db.sql import fetch_all, fetch_one
from app.modules.admin.service import SM, Admin, require_roles

router = APIRouter()

OVERVIEW_SQL = """
SELECT
  (SELECT count(*) FROM users WHERE status <> 'DELETED')                                  AS users,
  (SELECT count(*) FROM worker_profiles WHERE publication_state = 'PUBLISHED')            AS published_workers,
  (SELECT count(*) FROM worker_availability WHERE available_now_until > now())            AS available_now,
  (SELECT count(*) FROM jobs WHERE status IN ('OPEN','PARTIALLY_FILLED'))                 AS open_jobs,
  (SELECT count(*) FROM jobs WHERE created_at > now() - interval '7 days')                AS jobs_7d,
  (SELECT count(*) FROM assignments WHERE status IN ('CONFIRMED','IN_PROGRESS','COMPLETION_PENDING')) AS live_assignments,
  (SELECT count(*) FROM assignments WHERE status = 'COMPLETED')                           AS completed_assignments,
  (SELECT count(*) FROM offers WHERE status = 'ACCEPTED')                                 AS accepted_offers,
  (SELECT count(*) FROM offers WHERE status IN ('ACCEPTED','DECLINED','EXPIRED'))         AS answered_offers,
  (SELECT count(*) FROM reviews WHERE status = 'PUBLISHED')                               AS reviews,
  (SELECT round(avg(overall_score)::numeric, 2) FROM reviews WHERE status = 'PUBLISHED')  AS average_review,
  (SELECT count(*) FROM verification_records WHERE status = 'PENDING')                    AS pending_verifications,
  (SELECT count(*) FROM users WHERE status = 'SUSPENDED')                                 AS suspended_users,
  (SELECT count(*) FROM reports WHERE status IN ('OPEN','ASSIGNED','AWAITING_INFO'))      AS open_reports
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


# One row per day in Indian time, including days on which nothing happened.
TRENDS_SQL = """
WITH days AS (
  SELECT generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - CAST(:days AS int) + 1,
                         (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day')::date AS day
)
SELECT d.day,
  (SELECT count(*) FROM users WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)                AS sign_ups,
  (SELECT count(*) FROM jobs WHERE (published_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)               AS jobs,
  (SELECT count(*) FROM assignments WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)          AS hires,
  (SELECT count(*) FROM assignments WHERE (completed_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)        AS completed
FROM days d ORDER BY d.day
"""

FUNNEL_SQL = """
SELECT count(*) AS published,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM offers o WHERE o.job_id = j.id)
                      OR EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id))                      AS with_interest,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM assignments a WHERE a.job_id = j.id))                       AS hired,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM assignments a WHERE a.job_id = j.id AND a.status = 'COMPLETED')) AS completed
FROM jobs j WHERE j.published_at > now() - make_interval(days => CAST(:days AS int))
"""

TRADES_SQL = """
SELECT p.trade_code, t.label_en, count(DISTINCT p.job_id) AS jobs, sum(p.filled_count) AS filled, sum(p.openings) AS openings
FROM job_positions p JOIN jobs j ON j.id = p.job_id JOIN trades t ON t.code = p.trade_code
WHERE j.published_at > now() - make_interval(days => CAST(:days AS int))
GROUP BY p.trade_code, t.label_en ORDER BY jobs DESC LIMIT 10
"""


@router.get("/metrics/trends")
async def trends(
    sm: SM,
    _: Annotated[Admin, Depends(require_roles("ANALYST"))],
    days: Annotated[int, Query(ge=7, le=90)] = 30,
) -> dict:
    async with sm() as s:
        return {
            "days": await fetch_all(s, TRENDS_SQL, days=days),
            "funnel": await fetch_one(s, FUNNEL_SQL, days=days),
            "trades": await fetch_all(s, TRADES_SQL, days=days),
        }
