"""@job_handler: maps a job type to its handler function and retry policy.

    @job_handler("notifications.send", max_attempts=8)
    async def send_notification(payload: dict, ctx: JobContext) -> None: ...

worker.py imports every module's handlers.py so these decorators run before consuming.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


@dataclass
class JobContext:
    """What a handler gets besides its payload."""

    job_id: str
    attempt: int
    sessionmaker: async_sessionmaker[AsyncSession]
    mongo_db: Any | None = None


Handler = Callable[[dict[str, Any], JobContext], Awaitable[None]]


@dataclass(frozen=True)
class HandlerSpec:
    handler: Handler
    max_attempts: int
    queue: str


HANDLERS: dict[str, HandlerSpec] = {}


def job_handler(job_type: str, *, max_attempts: int = 5, queue: str = "default") -> Callable[[Handler], Handler]:
    """Register `func` as the handler for `job_type`. Handlers must be idempotent (DB §14.4)."""

    def decorator(func: Handler) -> Handler:
        if job_type in HANDLERS:
            raise RuntimeError(f"duplicate handler for {job_type}")
        HANDLERS[job_type] = HandlerSpec(func, max_attempts, queue)
        return func

    return decorator
