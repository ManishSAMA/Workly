"""enqueue(): add a job in the caller's transaction, so it commits with the business change."""

from datetime import datetime
from typing import Any

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.jobsqueue.models import BackgroundJob


async def enqueue(
    session: AsyncSession,
    job_type: str,
    payload: dict[str, Any],
    *,
    queue: str = "default",
    run_at: datetime | None = None,
    dedupe_key: str | None = None,
    priority: int = 0,
) -> BackgroundJob:
    """Insert a background job row using the caller's session (does NOT commit).

    Args:
        session: the use case's session; the job commits or rolls back with it.
        job_type: '<module>.<verb_or_event>', e.g. 'notifications.send'.
        payload: JSON-serialisable data. IDs and safe values only (no phone numbers).
        queue: 'default' or 'voice' (voice jobs are CPU heavy and run one at a time).
        run_at: earliest time to run; now if omitted.
        dedupe_key: if set, a second PENDING/RETRY/RUNNING job with the same type+key is rejected
            by the uq_jobs_dedupe index.
    """
    job = BackgroundJob(
        job_type=job_type,
        payload=payload,
        queue=queue,
        dedupe_key=dedupe_key,
        priority=priority,
        correlation_id=structlog.contextvars.get_contextvars().get("correlation_id"),
    )
    if run_at is not None:
        job.run_at = run_at
    session.add(job)
    return job
