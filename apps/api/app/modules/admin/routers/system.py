"""Admin routes: GET /admin/system, is the background work running; and retrying a job that gave up."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import settings
from app.core.errors import NotFound
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.infra.jobsqueue.schedule import SCHEDULE
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit
from app.modules.matching.public import CONFIG as MATCH_CONFIG

router = APIRouter()
Tech = Annotated[Admin, Depends(require_roles("TECH_ADMIN"))]


@router.get("/system")
async def system(sm: SM, _: Tech) -> dict:
    """Version, queue sizes, the last run of every periodic task, and the jobs that gave up.

    `worker_ok` is false when the most frequent task has not finished for 10 minutes: then nothing
    expires, no work is auto-confirmed and no account is erased.
    """
    async with sm() as s:
        queue = await fetch_all(s, "SELECT status, count(*) AS n FROM background_jobs GROUP BY status ORDER BY status")
        last = await fetch_all(
            s,
            "SELECT job_type, max(finished_at) AS finished_at FROM background_jobs "
            "WHERE status = 'SUCCEEDED' AND job_type = ANY(:types) GROUP BY job_type",
            types=list(SCHEDULE),
        )
        dead = await fetch_all(
            s,
            "SELECT id, job_type, attempts, last_error_code, finished_at FROM background_jobs WHERE status = 'DEAD' "
            "ORDER BY finished_at DESC LIMIT 50",
        )
        beat = await fetch_one(
            s,
            "SELECT count(*) AS n FROM background_jobs WHERE job_type = 'hiring.expire_jobs' AND status = 'SUCCEEDED' "
            "AND finished_at > now() - interval '10 minutes'",
        )
    finished = {r["job_type"]: r["finished_at"] for r in last}
    return {
        "version": settings.app_version,
        "environment": settings.env,
        "worker_ok": bool(beat and beat["n"]),
        "queue": {r["status"]: r["n"] for r in queue},
        "schedule": [
            {"job_type": name, "every_seconds": int(every.total_seconds()), "last_success": finished.get(name)}
            for name, every in SCHEDULE.items()
        ],
        "dead_jobs": dead,
    }


@router.post("/system/jobs/{job_id}/retry")
async def retry(job_id: uuid.UUID, sm: SM, admin: Tech) -> dict:
    """Queue a job that gave up once more."""
    async with sm() as s, s.begin():
        if not await execute(
            s,
            "UPDATE background_jobs SET status = 'RETRY', attempts = 0, run_at = now(), finished_at = NULL, "
            "dedupe_key = NULL WHERE id = :id AND status = 'DEAD'",
            id=job_id,
        ):
            raise NotFound("NOT_FOUND")
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action="system.retry_job",
            target_type="JOB_QUEUE",
            target_id=job_id,
        )
    return {"id": job_id, "status": "RETRY"}


@router.get("/match-config")
async def match_config(_: Annotated[Admin, Depends(require_roles("TECH_ADMIN", "ANALYST"))]) -> dict:
    """How candidates are scored right now. Read-only: the weights ship with the code and its tests."""
    return MATCH_CONFIG
