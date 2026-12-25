"""Housekeeping: delete short-lived rows that have done their job, so the tables stay small."""

from typing import Any

import structlog

from app.infra.db.sql import execute
from app.infra.jobsqueue import job_handler
from app.infra.jobsqueue.registry import JobContext

log = structlog.get_logger("housekeeping")

# Table -> what is safe to remove. Nothing here is a business record.
PURGE = {
    "otp_challenges": "expires_at < now() - interval '1 day'",
    "rate_limit_counters": "window_start < now() - interval '2 days'",
    "idempotency_records": "expires_at < now()",
    "auth_sessions": "absolute_expiry < now() - interval '30 days'",
    "notifications": "read_at < now() - interval '90 days'",
    "background_jobs": "status = 'SUCCEEDED' AND finished_at < now() - interval '3 days'",
}


@job_handler("health.purge_expired")
async def purge_expired(_: dict[str, Any], ctx: JobContext) -> None:
    removed = {}
    for table, condition in PURGE.items():
        async with ctx.sessionmaker() as s, s.begin():
            removed[table] = await execute(s, f"DELETE FROM {table} WHERE {condition}")  # noqa: S608  constants above
    log.info("purged", **removed)
