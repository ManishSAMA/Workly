"""Admin routes: /admin/roles, grant and revoke admin roles (SUPER_ADMIN only). Every write needs a
reason and leaves one audit_logs row (ADM-010). The first SUPER_ADMIN comes from `python -m seeds admin`."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import Field

from app.core.errors import Conflict, NotFound
from app.core.ids import new_id
from app.core.schemas import StrictModel
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit

router = APIRouter()
Super = Annotated[Admin, Depends(require_roles("SUPER_ADMIN"))]
Role = Literal["SUPPORT", "MODERATOR", "VERIFICATION_REVIEWER", "ANALYST", "TECH_ADMIN", "SUPER_ADMIN"]


class GrantIn(StrictModel):
    user_id: uuid.UUID
    role: Role
    reason: str = Field(min_length=5, max_length=300)


class RevokeIn(StrictModel):
    reason: str = Field(min_length=5, max_length=300)


@router.get("/roles")
async def list_grants(sm: SM, _: Super) -> dict:
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT g.id, g.user_id, u.display_name, g.role, g.reason, g.created_at FROM admin_role_grants g "
            "JOIN users u ON u.id = g.user_id WHERE g.revoked_at IS NULL ORDER BY g.created_at",
        )
    return {"items": items}


@router.post("/roles", status_code=201)
async def grant(body: GrantIn, sm: SM, admin: Super) -> dict:
    async with sm() as s, s.begin():
        if await fetch_one(s, "SELECT 1 FROM users WHERE id = :u AND status = 'ACTIVE'", u=body.user_id) is None:
            raise NotFound("NOT_FOUND")
        if await fetch_one(
            s,
            "SELECT 1 FROM admin_role_grants WHERE user_id = :u AND role = :r AND revoked_at IS NULL",
            u=body.user_id,
            r=body.role,
        ):
            raise Conflict("ALREADY_GRANTED")
        grant_id = new_id()
        await execute(
            s,
            "INSERT INTO admin_role_grants (id, user_id, role, granted_by, reason) VALUES (:id, :u, :r, :by, :why)",
            id=grant_id,
            u=body.user_id,
            r=body.role,
            by=admin.user_id,
            why=body.reason,
        )
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action="admin_role.grant",
            target_type="USER",
            target_id=body.user_id,
            reason=body.reason,
            role=body.role,
        )
    return {"id": grant_id, "user_id": body.user_id, "role": body.role}


@router.post("/roles/{grant_id}/revoke")
async def revoke(grant_id: uuid.UUID, body: RevokeIn, sm: SM, admin: Super) -> dict:
    async with sm() as s, s.begin():
        g = await fetch_one(
            s,
            "SELECT user_id, role FROM admin_role_grants WHERE id = :id AND revoked_at IS NULL FOR UPDATE",
            id=grant_id,
        )
        if g is None:
            raise NotFound("NOT_FOUND")
        if g["user_id"] == admin.user_id and g["role"] == "SUPER_ADMIN":
            raise Conflict("CANNOT_REVOKE_OWN_SUPER_ADMIN")  # keeps at least the caller able to fix mistakes
        await execute(
            s,
            "UPDATE admin_role_grants SET revoked_at = now(), revoked_by = :by, revoke_reason = :why WHERE id = :id",
            by=admin.user_id,
            why=body.reason,
            id=grant_id,
        )
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action="admin_role.revoke",
            target_type="USER",
            target_id=g["user_id"],
            reason=body.reason,
            role=g["role"],
        )
    return {"id": grant_id, "revoked": True}
