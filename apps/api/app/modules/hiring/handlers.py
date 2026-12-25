"""Background-job handlers for hiring. Each one is a thin call into lifecycle.py; the intervals are
in app/infra/jobsqueue/schedule.py."""

from typing import Any

from app.infra.jobsqueue import job_handler
from app.infra.jobsqueue.registry import JobContext
from app.modules.hiring import lifecycle


@job_handler("hiring.expire_offers")
async def expire_offers(_: dict[str, Any], ctx: JobContext) -> None:
    await lifecycle.expire_offers(ctx.sessionmaker)


@job_handler("hiring.expire_jobs")
async def expire_jobs(_: dict[str, Any], ctx: JobContext) -> None:
    await lifecycle.expire_jobs(ctx.sessionmaker)


@job_handler("hiring.auto_confirm_completion")
async def auto_confirm_completion(_: dict[str, Any], ctx: JobContext) -> None:
    await lifecycle.auto_confirm_completions(ctx.sessionmaker)
