"""Scheduler loop: only the worker holding the advisory lock enqueues periodic jobs (SAD §10.7).

If two worker containers run, the one holding pg_try_advisory_lock(hashtext('workly.scheduler'))
schedules; the other only consumes. If the leader dies, its session ends, the lock is
released, and another worker takes over within one loop interval.
"""

import asyncio
from datetime import UTC, datetime

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.infra.jobsqueue.enqueue import enqueue
from app.infra.jobsqueue.schedule import SCHEDULE

log = structlog.get_logger("scheduler")
LOOP_SECONDS = 15


async def scheduler_loop(engine: AsyncEngine, sm: async_sessionmaker[AsyncSession], stop: asyncio.Event) -> None:
    """Hold one connection for the advisory lock; enqueue due periodic jobs every 15 s."""
    async with engine.connect() as lock_conn:
        while not stop.is_set():
            is_leader = (
                await lock_conn.execute(text("SELECT pg_try_advisory_lock(hashtext('workly.scheduler'))"))
            ).scalar()
            await lock_conn.commit()
            if is_leader and SCHEDULE:
                now = datetime.now(UTC)
                async with sm() as session, session.begin():
                    for job_type, every in SCHEDULE.items():
                        slot = int(now.timestamp() // every.total_seconds())
                        # Skip if this slot's job already exists (dedupe index).
                        exists = (
                            await session.execute(
                                text("SELECT 1 FROM background_jobs WHERE job_type = :t AND dedupe_key = :k"),
                                {"t": job_type, "k": f"slot:{slot}"},
                            )
                        ).first()
                        if not exists:
                            await enqueue(session, job_type, {}, dedupe_key=f"slot:{slot}")
            try:
                await asyncio.wait_for(stop.wait(), timeout=LOOP_SECONDS)
            except TimeoutError:
                pass
    log.info("scheduler_stopped")
