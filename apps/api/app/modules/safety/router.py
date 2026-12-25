"""HTTP routes for safety: /blocks and /reports (API §21)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.infra.db.engine import get_sessionmaker
from app.modules.identity.deps import Principal, current_principal
from app.modules.safety import service
from app.modules.safety.schemas import BlockIn, ReportIn

router = APIRouter(tags=["safety"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]


@router.get("/blocks")
async def my_blocks(sm: SM, me: Caller) -> dict:
    return {"items": await service.list_blocks(sm, me.user_id)}


@router.post("/blocks", status_code=204)
async def block(body: BlockIn, sm: SM, me: Caller) -> Response:
    """Block a person. Blocking them twice is fine."""
    await service.block(sm, me.user_id, body.user_id)
    return Response(status_code=204)


@router.delete("/blocks/{user_id}", status_code=204)
async def unblock(user_id: uuid.UUID, sm: SM, me: Caller) -> Response:
    await service.unblock(sm, me.user_id, user_id)
    return Response(status_code=204)


@router.post("/reports", status_code=201)
async def report(body: ReportIn, sm: SM, me: Caller) -> dict:
    return await service.create_report(sm, me.user_id, body)


@router.get("/reports")
async def my_reports(sm: SM, me: Caller) -> dict:
    return {"items": await service.list_my_reports(sm, me.user_id)}


@router.get("/reports/{report_id}")
async def my_report(report_id: uuid.UUID, sm: SM, me: Caller) -> dict:
    return await service.get_my_report(sm, me.user_id, report_id)
