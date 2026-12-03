"""Health endpoints (API §26.1). Public, no auth, no rate limit.

    GET /health/live   -> the process answers
    GET /health/ready  -> PostgreSQL reachable within 1 s, Alembic at head, MongoDB ping within 500 ms

/ready returns 503 only when PostgreSQL or migrations fail. MongoDB down gives 200 "degraded",
because hiring, jobs, profiles, reviews and auth only need PostgreSQL (DB §15.3).
"""

import asyncio
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi import APIRouter, Request, Response
from sqlalchemy import text

from app.modules.health.schemas import LiveOut, ReadyChecks, ReadyOut

router = APIRouter(prefix="/health", tags=["health"])

_API_ROOT = Path(__file__).resolve().parents[3]  # apps/api


def _expected_alembic_head() -> str | None:
    """The newest migration revision shipped with this build."""
    cfg = Config(str(_API_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(_API_ROOT / "migrations"))
    return ScriptDirectory.from_config(cfg).get_current_head()


EXPECTED_HEAD = _expected_alembic_head()


@router.get("/live", response_model=LiveOut, summary="Liveness probe")
async def live() -> LiveOut:
    """The process is up and serving requests."""
    return LiveOut()


@router.get(
    "/ready",
    response_model=ReadyOut,
    summary="Readiness probe",
    responses={503: {"model": ReadyOut, "description": "PostgreSQL down or migrations behind"}},
)
async def ready(request: Request, response: Response) -> ReadyOut:
    """Check PostgreSQL, the Alembic revision and MongoDB."""
    postgres, migrations = "down", "unknown"
    try:
        async with request.app.state.db_engine.connect() as conn:
            await asyncio.wait_for(conn.execute(text("SELECT 1")), timeout=1.0)
            postgres = "ok"
            current = (await conn.execute(text("SELECT version_num FROM alembic_version"))).scalar()
            migrations = "ok" if current == EXPECTED_HEAD else "behind"
    except Exception:  # any failure means "not ready"; details go to logs, not the response
        if postgres == "ok":
            migrations = "behind"  # alembic_version table missing

    mongo = "down"
    try:
        await asyncio.wait_for(request.app.state.mongo_client.admin.command("ping"), timeout=0.5)
        mongo = "ok"
    except Exception:  # noqa: S110  MongoDB is optional for readiness
        pass

    if postgres != "ok" or migrations != "ok":
        status = "down"
        response.status_code = 503
    else:
        status = "ok" if mongo == "ok" else "degraded"
    return ReadyOut(status=status, checks=ReadyChecks(postgres=postgres, migrations=migrations, mongo=mongo))
