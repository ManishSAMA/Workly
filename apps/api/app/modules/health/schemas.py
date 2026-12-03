"""Response shapes for the health endpoints (API §26.1)."""

from typing import Literal

from app.core.schemas import ResponseModel


class LiveOut(ResponseModel):
    status: Literal["ok"] = "ok"


class ReadyChecks(ResponseModel):
    postgres: Literal["ok", "down"]
    migrations: Literal["ok", "behind", "unknown"]
    mongo: Literal["ok", "down"]


class ReadyOut(ResponseModel):
    """`degraded` = PostgreSQL fine but MongoDB down: the core marketplace still works (DB §15.3)."""

    status: Literal["ok", "degraded", "down"]
    checks: ReadyChecks
