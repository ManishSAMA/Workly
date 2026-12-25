"""Shared pieces of the admin API: who may call which area.

Roles come from admin_role_grants (DB §5) and are read on every admin request, so a revoked
role stops working at once even while the caller's access token is still valid.
SUPER_ADMIN may use every area.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import Forbidden
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import fetch_all
from app.modules.identity.deps import Principal, current_principal

SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
ALL_ROLES = ("SUPPORT", "MODERATOR", "VERIFICATION_REVIEWER", "ANALYST", "TECH_ADMIN", "SUPER_ADMIN")


@dataclass(frozen=True)
class Admin:
    user_id: uuid.UUID
    roles: frozenset[str]

    @property
    def role_label(self) -> str:
        return "SUPER_ADMIN" if "SUPER_ADMIN" in self.roles else ",".join(sorted(self.roles))


async def active_roles(s: AsyncSession, user_id: object) -> frozenset[str]:
    rows = await fetch_all(s, "SELECT role FROM admin_role_grants WHERE user_id = :u AND revoked_at IS NULL", u=user_id)
    return frozenset(r["role"] for r in rows)


def require_roles(*allowed: str) -> Callable[..., object]:
    """Dependency: 403 ADMIN_ROLE_REQUIRED unless the caller holds one of `allowed` (or SUPER_ADMIN).
    With no `allowed`, any admin role is enough."""

    async def dependency(sm: SM, me: Principal = Depends(current_principal)) -> Admin:
        async with sm() as s:
            roles = await active_roles(s, me.user_id)
        if not roles or not ("SUPER_ADMIN" in roles or not allowed or roles & set(allowed)):
            raise Forbidden("ADMIN_ROLE_REQUIRED")
        return Admin(me.user_id, roles)

    return dependency
