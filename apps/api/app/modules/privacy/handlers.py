"""Background-job handlers for privacy: erase accounts whose grace period is over."""

from typing import Any

from app.infra.jobsqueue import job_handler
from app.infra.jobsqueue.registry import JobContext
from app.modules.privacy import deletion


@job_handler("privacy.execute_deletions")
async def execute_deletions(_: dict[str, Any], ctx: JobContext) -> None:
    await deletion.execute_due(ctx.sessionmaker)
