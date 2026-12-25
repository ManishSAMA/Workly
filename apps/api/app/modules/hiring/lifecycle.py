"""The clock side of hiring: what ends by itself when nobody acts (run by the background worker).

Each function handles everything that is due in one short transaction and returns how many rows it
changed. Running one twice changes nothing the second time, so an overlap or a retry is harmless.
"""

import uuid
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.infra.db.sql import execute, fetch_all
from app.modules.hiring.service import _after_completed, _event, _expire_stale_offers
from app.modules.notifications import public as notify

type SM = async_sessionmaker[AsyncSession]

BATCH = 200  # rows per run; the job runs every minute, so a backlog clears quickly


async def expire_offers(sm: SM) -> int:
    """Offers past their deadline end, and an instant job with none left falls back to the ranked list."""
    async with sm() as s, s.begin():
        due = await fetch_all(
            s,
            "SELECT DISTINCT job_id FROM offers WHERE status = 'SENT' AND expires_at <= now() LIMIT :n",
            n=BATCH,
        )
        for row in due:
            await _expire_stale_offers(s, row["job_id"])
    return len(due)


async def close_openings_of_expired_job(s: AsyncSession, job_id: uuid.UUID) -> str:
    """End the hiring side of a job whose time ran out. Returns the job's new status.

    Nobody hired            -> EXPIRED.
    Some openings filled    -> the empty ones close; the job is FILLED with the people it has, or
                               COMPLETED when they already finished.
    """
    await execute(
        s,
        "UPDATE offers SET status = 'EXPIRED', responded_at = now() WHERE job_id = :j AND status = 'SENT'",
        j=job_id,
    )
    for a in await fetch_all(
        s,
        "UPDATE applications SET status = 'EXPIRED', updated_at = now() "
        "WHERE job_id = :j AND status IN ('SUBMITTED','SHORTLISTED') RETURNING id, worker_user_id",
        j=job_id,
    ):
        await notify.notify(
            s,
            a["worker_user_id"],
            "APPLICATION_EXPIRED",
            "A job you applied to has closed",
            job_id=job_id,
            application_id=a["id"],
        )
    await execute(
        s, "UPDATE dispatch_rounds SET status = 'TIMED_OUT' WHERE job_id = :j AND status = 'ACTIVE'", j=job_id
    )
    # Keep the openings that were filled, close the ones that never were.
    await execute(
        s,
        "UPDATE job_positions SET openings = GREATEST(filled_count, 1), "
        "status = CASE WHEN filled_count > 0 THEN 'FILLED' ELSE 'CLOSED' END, updated_at = now() "
        "WHERE job_id = :j AND status IN ('OPEN','PARTIALLY_FILLED')",
        j=job_id,
    )
    row = (
        await fetch_all(
            s,
            "UPDATE jobs j SET status = CASE WHEN x.live > 0 THEN 'FILLED' WHEN x.done > 0 THEN 'COMPLETED' "
            "ELSE 'EXPIRED' END, version = version + 1, updated_at = now() FROM (SELECT "
            "count(*) FILTER (WHERE status IN ('CONFIRMED','IN_PROGRESS','COMPLETION_PENDING')) AS live, "
            "count(*) FILTER (WHERE status = 'COMPLETED') AS done FROM assignments WHERE job_id = :j) x "
            "WHERE j.id = :j RETURNING j.status",
            j=job_id,
        )
    )[0]
    return str(row["status"])


async def expire_jobs(sm: SM) -> int:
    """Open jobs past expires_at stop hiring; the hirer hears about it when nobody was hired."""
    async with sm() as s, s.begin():
        due = await fetch_all(
            s,
            "SELECT id, owner_id, title FROM jobs WHERE status IN ('OPEN','PARTIALLY_FILLED') AND expires_at <= now() "
            "ORDER BY expires_at LIMIT :n FOR UPDATE SKIP LOCKED",
            n=BATCH,
        )
        for job in due:
            if await close_openings_of_expired_job(s, job["id"]) == "EXPIRED":
                await notify.notify(
                    s,
                    job["owner_id"],
                    "JOB_EXPIRED",
                    f"'{job['title']}' expired without a hire",
                    "You can post it again with one tap.",
                    job_id=job["id"],
                )
    return len(due)


async def auto_confirm_completions(sm: SM) -> int:
    """Work the hirer neither confirmed nor reported within the window counts as confirmed."""
    async with sm() as s, s.begin():
        due = await fetch_all(
            s,
            "SELECT a.id, a.job_id, a.worker_user_id, a.demand_user_id, j.title FROM assignments a "
            "JOIN jobs j ON j.id = a.job_id WHERE a.status = 'COMPLETION_PENDING' "
            "AND a.completion_initiated_at <= now() - CAST(:window AS interval) "
            # A dispute stops the clock until an admin has dealt with it.
            "AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.target_type = 'ASSIGNMENT' AND r.target_id = a.id "
            "                AND r.status IN ('OPEN','ASSIGNED','AWAITING_INFO')) "
            "ORDER BY a.completion_initiated_at LIMIT :n FOR UPDATE OF a SKIP LOCKED",
            window=timedelta(hours=settings.completion_auto_confirm_hours),
            n=BATCH,
        )
        for a in due:
            await execute(
                s,
                "UPDATE assignments SET status = 'COMPLETED', completed_at = now(), version = version + 1, "
                "updated_at = now() WHERE id = :id",
                id=a["id"],
            )
            await _event(s, a["id"], None, "SYSTEM", "COMPLETION_PENDING", "COMPLETED", "AUTO_CONFIRMED")
            await _after_completed(s, a["id"], a["job_id"])
            for user_id in (a["worker_user_id"], a["demand_user_id"]):
                await notify.notify(
                    s,
                    user_id,
                    "ASSIGNMENT_COMPLETED",
                    f"'{a['title']}' is complete. Please leave a review.",
                    assignment_id=a["id"],
                )
    return len(due)
