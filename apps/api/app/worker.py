"""Background worker process: job consumers + scheduler (SAD §10.7).

Run:  python -m app.worker                 (both queues + scheduler)
      WORKER_QUEUES=voice python -m app.worker   (one queue only, e.g. a dedicated voice box)

Process model: one asyncio loop running
  1. job_consumer("default", concurrency=4)  notifications, projections, expiry, media processing
  2. job_consumer("voice", concurrency=1)    transcription is CPU heavy: one at a time
  3. scheduler_loop()                        only while holding the scheduler advisory lock
SIGTERM / Ctrl+C: stop claiming new jobs, let in-flight ones finish, then exit.
"""

import asyncio
import importlib
import os
import pkgutil
import signal

import structlog

import app.modules
from app.core.config import settings
from app.core.logging import configure_logging
from app.infra.db.engine import create_engine, create_sessionmaker
from app.infra.jobsqueue.consumer import job_consumer
from app.infra.jobsqueue.registry import HANDLERS
from app.infra.jobsqueue.scheduler import scheduler_loop
from app.infra.mongo.client import create_client

log = structlog.get_logger("worker")

QUEUE_CONCURRENCY = {"default": 4, "voice": 1}


def import_all_handlers() -> None:
    """Import every module's handlers.py so their @job_handler registrations run."""
    for mod in pkgutil.iter_modules(app.modules.__path__):
        try:
            importlib.import_module(f"app.modules.{mod.name}.handlers")
        except ModuleNotFoundError as exc:
            if exc.name != f"app.modules.{mod.name}.handlers":
                raise


async def main() -> None:
    configure_logging(settings.log_level, json_logs=settings.env in ("staging", "production"))
    import_all_handlers()
    queues = [q for q in os.environ.get("WORKER_QUEUES", "default,voice").split(",") if q]
    log.info("worker_starting", queues=queues, handlers=sorted(HANDLERS))

    engine = create_engine()
    sm = create_sessionmaker(engine)
    mongo_client = create_client(settings.mongo_uri)
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop.set)

    tasks = [
        asyncio.create_task(job_consumer(sm, q, QUEUE_CONCURRENCY.get(q, 1), stop, mongo_client[settings.mongo_db]))
        for q in queues
    ]
    tasks.append(asyncio.create_task(scheduler_loop(engine, sm, stop)))
    await asyncio.gather(*tasks)

    await mongo_client.close()
    await engine.dispose()
    log.info("worker_stopped")


if __name__ == "__main__":
    asyncio.run(main())
