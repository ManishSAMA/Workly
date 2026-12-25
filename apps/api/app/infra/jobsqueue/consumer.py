"""Job consumer: claims due jobs with FOR UPDATE SKIP LOCKED and runs their handlers (SAD §10.8).

Safe with many concurrent workers: each claim locks distinct rows. A RUNNING job carries a
lease (locked_until); if a worker dies, the lease expires and the job can be claimed again.
"""

import asyncio
import os
import socket
from datetime import UTC, datetime, timedelta

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.jobsqueue.errors import PermanentError, RetryableError
from app.infra.jobsqueue.registry import HANDLERS, JobContext

log = structlog.get_logger("jobs")

WORKER_ID = f"{socket.gethostname()}-{os.getpid()}"
LEASE = timedelta(minutes=5)
IDLE_SLEEP_SECONDS = 1.0

_CLAIM_SQL = text("""
UPDATE background_jobs
   SET status = 'RUNNING', attempts = attempts + 1, locked_by = :worker,
       locked_until = now() + make_interval(secs => :lease), started_at = now()
 WHERE id IN (SELECT id FROM background_jobs
               WHERE queue = :queue AND ((status IN ('PENDING','RETRY') AND run_at <= now())
                  OR (status = 'RUNNING' AND locked_until < now()))  -- its worker died
               ORDER BY priority DESC, run_at
               LIMIT :batch
               FOR UPDATE SKIP LOCKED)
RETURNING id, job_type, payload, attempts, max_attempts
""")


def backoff(attempt: int) -> timedelta:
    """Exponential backoff: 10 s, 20 s, 40 s ... capped at 15 minutes."""
    return timedelta(seconds=min(10 * 2 ** (attempt - 1), 900))


async def _finish(
    sm: async_sessionmaker[AsyncSession],
    job_id: str,
    status: str,
    error: str | None = None,
    run_at: datetime | None = None,
) -> None:
    async with sm() as session, session.begin():
        await session.execute(
            text("""
            UPDATE background_jobs SET status = :status, last_error_code = :error, locked_by = NULL,
                   locked_until = NULL, run_at = COALESCE(:run_at, run_at),
                   finished_at = CASE WHEN :status IN ('SUCCEEDED','DEAD') THEN now() END
             WHERE id = :id"""),
            {"status": status, "error": error, "run_at": run_at, "id": job_id},
        )


async def run_one_batch(
    sm: async_sessionmaker[AsyncSession], queue: str, batch: int, mongo_db: object | None = None
) -> int:
    """Claim and run up to `batch` jobs. Returns how many were claimed."""
    async with sm() as session, session.begin():
        rows = (
            await session.execute(
                _CLAIM_SQL, {"worker": WORKER_ID, "lease": LEASE.total_seconds(), "queue": queue, "batch": batch}
            )
        ).all()
    for job_id, job_type, payload, attempts, max_attempts in rows:
        spec = HANDLERS.get(job_type)
        if spec is None:
            log.error("job_no_handler", job_type=job_type, job_id=str(job_id))
            await _finish(sm, job_id, "DEAD", "NO_HANDLER")
            continue
        try:
            await spec.handler(payload, JobContext(str(job_id), attempts, sm, mongo_db))
            await _finish(sm, job_id, "SUCCEEDED")
        except PermanentError as exc:
            await _finish(sm, job_id, "DEAD", exc.code)
        except Exception as exc:  # retry anything else until max_attempts
            code = exc.code if isinstance(exc, RetryableError) else type(exc).__name__
            dead = attempts >= min(max_attempts, spec.max_attempts)
            log.warning("job_failed", job_type=job_type, attempt=attempts, dead=dead, error=code)
            await _finish(
                sm, job_id, "DEAD" if dead else "RETRY", code, None if dead else datetime.now(UTC) + backoff(attempts)
            )
    return len(rows)


async def job_consumer(
    sm: async_sessionmaker[AsyncSession],
    queue: str,
    concurrency: int,
    stop: asyncio.Event,
    mongo_db: object | None = None,
) -> None:
    """Loop until `stop` is set: claim a batch, run it, sleep briefly when idle."""
    log.info("consumer_started", queue=queue, concurrency=concurrency)
    while not stop.is_set():
        try:
            claimed = await run_one_batch(sm, queue, concurrency, mongo_db)
        except Exception:
            log.exception("consumer_error", queue=queue)
            claimed = 0
        if not claimed:
            try:
                await asyncio.wait_for(stop.wait(), timeout=IDLE_SLEEP_SECONDS)
            except TimeoutError:
                pass
