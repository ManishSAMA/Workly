"""Admin routes: /admin/users, suspension and reinstatement. Every write needs a reason and leaves one
audit_logs row (ADM-010). Suspending also revokes every session, so the user is signed out at once."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from app.core.errors import Conflict, NotFound
from app.core.schemas import StrictModel
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit
from app.modules.identity import public as identity_public
from app.modules.realtime import public as realtime

router = APIRouter()
Staff = Annotated[Admin, Depends(require_roles("SUPPORT", "MODERATOR"))]


class ReasonIn(StrictModel):
    reason: str = Field(min_length=5, max_length=300)


@router.get("/users")
async def list_users(
    sm: SM, _: Staff, q: str | None = Query(default=None, max_length=60), status: str | None = None
) -> dict:
    """Newest first. `q` matches the name or the end of the phone number."""
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT u.id, u.display_name, u.phone_e164, u.status, u.status_reason, u.is_demo, u.created_at, "
            "ARRAY(SELECT c.capability FROM user_capabilities c WHERE c.user_id = u.id) AS capabilities, "
            "EXISTS (SELECT 1 FROM admin_role_grants g WHERE g.user_id = u.id AND g.revoked_at IS NULL) AS is_admin "
            "FROM users u WHERE u.status <> 'DELETED' "
            "AND (CAST(:q AS text) IS NULL OR u.display_name ILIKE '%' || :q || '%' OR u.phone_e164 LIKE '%' || :q) "
            "AND (CAST(:st AS text) IS NULL OR u.status = :st) ORDER BY u.created_at DESC LIMIT 100",
            q=q or None,
            st=status or None,
        )
    return {"items": items}


@router.get("/users/{user_id}")
async def user_detail(user_id: uuid.UUID, sm: SM, _: Staff) -> dict:
    async with sm() as s:
        user = await fetch_one(
            s,
            "SELECT id, display_name, phone_e164, locale, status, status_reason, is_demo, created_at FROM users "
            "WHERE id = :u",
            u=user_id,
        )
        if user is None:
            raise NotFound("NOT_FOUND")
        user["capabilities"] = [
            r["capability"]
            for r in await fetch_all(s, "SELECT capability FROM user_capabilities WHERE user_id = :u", u=user_id)
        ]
        user["roles"] = [
            r["role"]
            for r in await fetch_all(
                s, "SELECT role FROM admin_role_grants WHERE user_id = :u AND revoked_at IS NULL", u=user_id
            )
        ]
        user["verifications"] = await fetch_all(
            s,
            "SELECT kind, status, is_mock, decided_at FROM verification_records WHERE subject_user_id = :u",
            u=user_id,
        )
        user["counts"] = await fetch_one(
            s,
            "SELECT (SELECT count(*) FROM jobs WHERE owner_id = :u) AS jobs, "
            "(SELECT count(*) FROM assignments WHERE worker_user_id = :u OR demand_user_id = :u) AS assignments, "
            "(SELECT count(*) FROM reviews WHERE subject_id = :u AND status = 'PUBLISHED') AS reviews_received",
            u=user_id,
        )
        user["audit"] = await fetch_all(
            s,
            "SELECT action, reason, created_at FROM audit_logs WHERE target_id = :u ORDER BY created_at DESC LIMIT 20",
            u=user_id,
        )
    return user


async def _set_status(sm: SM, admin: Admin, user_id: uuid.UUID, reason: str, suspend: bool) -> dict:
    if suspend and user_id == admin.user_id:
        raise Conflict("CANNOT_SUSPEND_SELF")
    async with sm() as s, s.begin():
        user = await fetch_one(s, "SELECT status FROM users WHERE id = :u FOR UPDATE", u=user_id)
        if user is None or user["status"] == "DELETED":
            raise NotFound("NOT_FOUND")
        want_from, want_to = (("ACTIVE", "PENDING_DELETION"), "SUSPENDED") if suspend else (("SUSPENDED",), "ACTIVE")
        if user["status"] not in want_from:
            raise Conflict("INVALID_STATE")
        await execute(
            s,
            "UPDATE users SET status = :st, status_reason = :r, version = version + 1, updated_at = now() WHERE id = :u",
            st=want_to,
            r="ADMIN_SUSPENDED" if suspend else None,
            u=user_id,
        )
        if suspend:
            await identity_public.revoke_all_sessions(s, user_id, "ACCOUNT_SUSPENDED")
        await audit.record(
            s,
            actor_id=admin.user_id,
            actor_role=admin.role_label,
            action="user.suspend" if suspend else "user.reinstate",
            target_type="USER",
            target_id=user_id,
            reason=reason,
        )
    if suspend:  # after the commit: their next request and any open socket end now
        identity_public.forget(user_id)
        await realtime.disconnect_user(user_id)
    return {"id": user_id, "status": want_to}


@router.post("/users/{user_id}/suspend")
async def suspend(user_id: uuid.UUID, body: ReasonIn, sm: SM, admin: Staff) -> dict:
    return await _set_status(sm, admin, user_id, body.reason, suspend=True)


@router.post("/users/{user_id}/reinstate")
async def reinstate(user_id: uuid.UUID, body: ReasonIn, sm: SM, admin: Staff) -> dict:
    return await _set_status(sm, admin, user_id, body.reason, suspend=False)
