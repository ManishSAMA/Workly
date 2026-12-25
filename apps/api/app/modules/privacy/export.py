"""Builds the data-export JSON for a user: everything Workly holds about them, in one file.

Other people appear only as the names the user already sees in the app, never with contact details.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.ids import new_id
from app.core.ratelimit import enforce
from app.infra.db.sql import execute, fetch_all, fetch_one

type SM = async_sessionmaker[AsyncSession]

# Section -> query. Each one selects by :u only, so nobody else's rows can slip in.
SECTIONS: dict[str, str] = {
    "consents": "SELECT purpose, action, notice_version, created_at FROM consent_records WHERE user_id = :u "
    "ORDER BY created_at",
    "worker_trades": "SELECT wt.trade_code, wt.is_primary, wt.experience_years, wt.skill_level, wt.expected_hourly_paise, "
    "wt.expected_daily_paise, wt.expected_monthly_paise FROM worker_trades wt "
    "JOIN worker_profiles wp ON wp.id = wt.worker_id WHERE wp.user_id = :u",
    "worker_skills": "SELECT ws.skill_code FROM worker_skills ws JOIN worker_profiles wp ON wp.id = ws.worker_id "
    "WHERE wp.user_id = :u",
    "jobs_posted": "SELECT j.id, j.demand_type, j.status, j.title, j.address_line, j.start_at, j.created_at, "
    "r.content->>'description' AS description FROM jobs j LEFT JOIN job_revisions r ON r.id = j.current_revision_id "
    "WHERE j.owner_id = :u ORDER BY j.created_at",
    "applications": "SELECT a.id, j.title, a.status, a.message, a.created_at FROM applications a "
    "JOIN jobs j ON j.id = a.job_id WHERE a.worker_user_id = :u ORDER BY a.created_at",
    "offers": "SELECT o.id, j.title, o.status, o.created_at, o.responded_at FROM offers o JOIN jobs j ON j.id = o.job_id "
    "WHERE o.worker_user_id = :u ORDER BY o.created_at",
    "assignments": "SELECT a.id, j.title, a.status, CASE WHEN a.worker_user_id = :u THEN 'WORKER' ELSE 'HIRER' END AS role, "
    "a.started_at, a.completed_at, a.cancel_reason, a.created_at FROM assignments a JOIN jobs j ON j.id = a.job_id "
    "WHERE :u IN (a.worker_user_id, a.demand_user_id) ORDER BY a.created_at",
    "reviews_written": "SELECT overall_score, comment, published_at FROM reviews WHERE reviewer_id = :u",
    "reviews_received": "SELECT overall_score, comment, published_at FROM reviews WHERE subject_id = :u "
    "AND status = 'PUBLISHED'",
    "reports_filed": "SELECT target_type, category, description, status, created_at FROM reports WHERE reporter_id = :u",
    "verifications": "SELECT kind, status, is_mock, created_at, decided_at FROM verification_records "
    "WHERE subject_user_id = :u",
    "notifications": "SELECT kind, title, body, created_at, read_at FROM notifications WHERE user_id = :u "
    "ORDER BY created_at",
    "pictures": "SELECT id, kind, size_bytes, created_at FROM media_objects WHERE owner_id = :u AND state = 'READY'",
    "sessions": "SELECT user_agent, created_at, last_used_at, revoked_at FROM auth_sessions WHERE user_id = :u",
}


async def build_export(sm: SM, user_id: uuid.UUID) -> dict[str, Any]:
    """Collect the export and log that it was asked for. Limited to 2 a day.

    Raises:
        RateLimited: a third export within a day.
    """
    await enforce(sm, "export", str(user_id))
    async with sm() as s, s.begin():
        out: dict[str, Any] = {
            "exported_at": datetime.now(UTC),
            "account": await fetch_one(
                s,
                "SELECT id, phone_e164, email, display_name, locale, status, created_at FROM users WHERE id = :u",
                u=user_id,
            ),
            "worker_profile": await fetch_one(
                s,
                "SELECT wp.display_name, wp.bio, l.name_en AS locality, l.city, wp.service_radius_km, wp.publication_state, "
                "ST_Y(wp.base_location::geometry) AS base_lat, ST_X(wp.base_location::geometry) AS base_lng, "
                "wa.weekly_schedule, wa.status_note, wp.created_at FROM worker_profiles wp "
                "JOIN localities l ON l.id = wp.locality_id LEFT JOIN worker_availability wa ON wa.worker_id = wp.id "
                "WHERE wp.user_id = :u",
                u=user_id,
            ),
            "hirer_profile": await fetch_one(
                s,
                "SELECT display_name, account_kind, business_name, created_at FROM demand_profiles WHERE user_id = :u",
                u=user_id,
            ),
        }
        for name, sql in SECTIONS.items():
            out[name] = await fetch_all(s, sql, u=user_id)
        await execute(
            s,
            "INSERT INTO privacy_requests (id, user_id, kind, status, completed_at) "
            "VALUES (:id, :u, 'ACCESS_EXPORT', 'COMPLETED', now())",
            id=new_id(),
            u=user_id,
        )
    return out
