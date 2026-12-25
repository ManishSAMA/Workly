"""FastAPI dependencies used by every router (API §4.8).

Other modules' routers import from here: the one allowed exception to "import only
public.py", because routers need FastAPI-shaped dependencies (Folder Structure §6.3.1).
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass, field

import jwt
from fastapi import Header, Request

from app.core.errors import AuthRequired, Forbidden
from app.core.security import decode_access_token
from app.modules.identity import session_guard
from app.modules.identity.domain import Capability


@dataclass(frozen=True)
class Principal:
    """The signed-in caller, as read from the access token."""

    user_id: uuid.UUID
    session_id: uuid.UUID
    capabilities: frozenset[Capability] = field(default_factory=frozenset)
    is_admin: bool = False  # holds an active admin role; permissions are resolved per request
    permissions: frozenset[str] = field(default_factory=frozenset)


async def current_principal(request: Request, authorization: str | None = Header(default=None)) -> Principal:
    """Verify the Bearer token and return the caller. 401 AUTH_REQUIRED / AUTH_EXPIRED otherwise.

    After the signature and expiry it checks that the session was not revoked and the account not
    suspended (session_guard, remembered for a few seconds).
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AuthRequired("AUTH_REQUIRED")
    try:
        claims = decode_access_token(authorization.split(" ", 1)[1])
    except jwt.ExpiredSignatureError as exc:
        raise AuthRequired("AUTH_EXPIRED") from exc
    except jwt.PyJWTError as exc:
        raise AuthRequired("AUTH_REQUIRED") from exc
    user_id, session_id = uuid.UUID(claims["sub"]), uuid.UUID(claims["sid"])
    await session_guard.ensure_live(request.app.state.sessionmaker, user_id, session_id)
    return Principal(
        user_id=user_id,
        session_id=session_id,
        capabilities=frozenset(Capability(c) for c in claims.get("caps", [])),
        is_admin=bool(claims.get("adm", False)),
        permissions=frozenset(claims.get("perms", [])),
    )


async def optional_principal(request: Request, authorization: str | None = Header(default=None)) -> Principal | None:
    """Like current_principal, but None when no Authorization header was sent.

    Used by /auth/otp/* where the bearer is optional (needed only for REAUTH). A header that
    IS sent must still be valid: an expired token gives 401 AUTH_EXPIRED, not anonymous access.
    """
    if authorization is None:
        return None
    return await current_principal(request, authorization)


def require_capability(cap: Capability) -> Callable[..., object]:
    """Dependency factory: 403 FORBIDDEN unless the caller holds `cap`."""
    from fastapi import Depends

    async def dependency(principal: Principal = Depends(current_principal)) -> Principal:
        if cap not in principal.capabilities:
            raise Forbidden("FORBIDDEN", fields={"capability": cap.value})
        return principal

    return dependency


def require_permission(permission: str) -> Callable[..., object]:
    """Dependency factory: 403 FORBIDDEN unless an admin role grants `permission`."""
    from fastapi import Depends

    async def dependency(principal: Principal = Depends(current_principal)) -> Principal:
        if permission not in principal.permissions:
            raise Forbidden("FORBIDDEN", fields={"permission": permission})
        return principal

    return dependency
