"""Admin routes: GET /admin/audit, the audit trail of admin actions, newest first."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.infra.db.sql import fetch_all
from app.modules.admin.service import SM, Admin, require_roles

router = APIRouter()


@router.get("/audit")
async def audit_log(sm: SM, _: Annotated[Admin, Depends(require_roles("TECH_ADMIN"))]) -> dict:
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT a.id, a.action, a.actor_role, a.target_type, a.target_id, a.reason, a.metadata, a.created_at, "
            "u.display_name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id "
            "ORDER BY a.created_at DESC LIMIT 200",
        )
    return {"items": items}
