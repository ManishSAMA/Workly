"""Public interface of the matching module: the ONLY names other modules may import (SAD §9.5).

rank_candidates() is the heart of Workly: it finds eligible workers for one position with one
PostGIS query (SAD §15.9) and orders them with the explainable score of scoring.py (SAD §15.8).
Hirers see this ranked list and can pick a worker; instant dispatch sends offers to its top 5.
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.db.sql import fetch_all, fetch_one
from app.modules.matching.scoring import CONFIG, Candidate, Request, explain, is_available_soon, score

__all__ = ["CONFIG", "rank_candidates"]

# Hard filters in SQL (SAD §15.9): published profile, active user, has the trade, inside both
# radii, enough experience, not the job owner, no block either way, not already assigned here.
CANDIDATES_SQL = """
SELECT wp.user_id, wp.display_name, wp.photo_media_id,
       ST_Distance(wp.base_location, j.location) / 1000.0 AS distance_km,
       -- Snapped (~500 m) point for the hirer's map; base_location never leaves the API.
       ST_Y(wp.display_location::geometry) AS lat, ST_X(wp.display_location::geometry) AS lng,
       wt.is_primary, wt.experience_years, wt.wage_negotiable,
       CASE p.pay_unit WHEN 'HOUR' THEN wt.expected_hourly_paise WHEN 'DAY' THEN wt.expected_daily_paise
                       WHEN 'MONTH' THEN wt.expected_monthly_paise END AS expected_paise,
       COALESCE(wa.available_now_until > now(), false) AS available_now,
       wa.weekly_schedule,
       COALESCE(ra.smoothed_score, 4.0) AS smoothed_score,
       COALESCE(ra.published_review_count, 0) AS review_count,
       l.name_en AS locality_name,
       ARRAY(SELECT ws.skill_code FROM worker_skills ws WHERE ws.worker_id = wp.id) AS skills,
       ARRAY(SELECT v.kind FROM verification_records v WHERE v.subject_user_id = wp.user_id
             AND v.status = 'VERIFIED' AND v.kind <> 'PHONE' ORDER BY v.kind) AS verified
FROM job_positions p
JOIN jobs j               ON j.id = p.job_id
JOIN worker_trades wt     ON wt.trade_code = p.trade_code AND wt.experience_years >= p.min_experience_years
JOIN worker_profiles wp   ON wp.id = wt.worker_id AND wp.publication_state = 'PUBLISHED'
JOIN users u              ON u.id = wp.user_id AND u.status = 'ACTIVE'
JOIN localities l         ON l.id = wp.locality_id
LEFT JOIN worker_availability wa   ON wa.worker_id = wp.id
LEFT JOIN reputation_aggregates ra ON ra.user_id = wp.user_id AND ra.as_role = 'WORKER'
WHERE p.id = :position_id
  AND (CAST(:only AS uuid) IS NULL OR wp.user_id = :only)
  AND ST_DWithin(wp.base_location, j.location, LEAST(j.search_radius_km, wp.service_radius_km) * 1000)
  AND wp.user_id <> j.owner_id
  AND NOT EXISTS (SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = j.owner_id AND b.blocked_id = wp.user_id)
                     OR (b.blocker_id = wp.user_id AND b.blocked_id = j.owner_id))
  AND NOT EXISTS (SELECT 1 FROM assignments a
                  WHERE a.position_id = p.id AND a.worker_user_id = wp.user_id AND a.status <> 'CANCELLED')
ORDER BY distance_km
LIMIT 500
"""


async def rank_candidates(
    session: AsyncSession, position_id: uuid.UUID, limit: int = 50, only_user_id: uuid.UUID | None = None
) -> list[dict]:
    """Eligible workers for one position, best first, each with score, points and reasons.

    Ties break on distance, then user id (SAD §15.13 tie_breakers). Instant jobs drop workers
    who are neither available now nor available soon. `only_user_id` scores one worker (for an
    application) without loading everybody else.
    """
    pos = await fetch_one(
        session,
        "SELECT p.required_skills, p.pay_paise, j.search_radius_km, j.demand_type "
        "FROM job_positions p JOIN jobs j ON j.id = p.job_id WHERE p.id = :id",
        id=position_id,
    )
    if pos is None:
        return []
    request = Request(
        radius_km=float(pos["search_radius_km"]),
        required_skills=frozenset(pos["required_skills"] or []),
        instant=pos["demand_type"] == "INSTANT",
        pay_paise=pos["pay_paise"],
    )
    now = datetime.now(UTC)
    ranked = []
    for row in await fetch_all(session, CANDIDATES_SQL, position_id=position_id, only=only_user_id):
        soon = is_available_soon(row["weekly_schedule"], now)
        if request.instant and not (row["available_now"] or soon):
            continue
        cand = Candidate(
            distance_km=float(row["distance_km"]),
            is_primary=row["is_primary"],
            worker_skills=frozenset(row["skills"] or []),
            experience_years=row["experience_years"],
            smoothed_score=float(row["smoothed_score"]),
            available_now=row["available_now"],
            available_soon=soon,
            expected_paise=row["expected_paise"],
            wage_negotiable=row["wage_negotiable"],
        )
        total, points = score(cand, request)
        ranked.append(
            {
                "user_id": row["user_id"],
                "display_name": row["display_name"],
                "photo_media_id": row["photo_media_id"],
                "locality_name": row["locality_name"],
                "distance_km": round(cand.distance_km, 1),
                "lat": row["lat"],
                "lng": row["lng"],
                "experience_years": cand.experience_years,
                "available_now": cand.available_now,
                "rating": round(cand.smoothed_score, 2),
                "review_count": row["review_count"],
                "expected_paise": cand.expected_paise,
                "score": round(total, 1),
                "points": {k: round(v, 1) for k, v in points.items()},
                "reasons": explain(points, cand, request),
                "verified": list(row["verified"] or []),  # demo badges; not part of the score
            }
        )
    ranked.sort(key=lambda c: (-c["score"], c["distance_km"], str(c["user_id"])))
    for i, c in enumerate(ranked, start=1):
        c["rank"] = i
    return ranked[:limit]
