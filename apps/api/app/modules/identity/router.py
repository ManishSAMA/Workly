"""HTTP routes for identity (API §10). Thin by design: declare auth, idempotency and rate
limits, call one service function, turn the result into a response. No business rules here.

Cookies are set here rather than in the service because they are an HTTP concern; the service
returns the values to put in them (service.IssuedSession).
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Body, Cookie, Depends, Header, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import AuthRequired, error_body
from app.core.idempotency import IdempotencyContext, idempotent
from app.core.ratelimit import client_ip_hash, rate_limit
from app.infra.db.engine import get_sessionmaker
from app.modules.identity import service
from app.modules.identity.deps import Principal, current_principal, optional_principal
from app.modules.identity.schemas import (
    CapabilityIn,
    CapabilityOut,
    MeOut,
    MePatchIn,
    OtpChallengeOut,
    OtpRequestIn,
    OtpVerifyIn,
    ReauthOut,
    RefreshTokenIn,
    SessionsOut,
    SignInOut,
)
from app.modules.identity.tokens import (
    CSRF_COOKIE,
    REFRESH_COOKIE,
    clear_auth_cookies,
    format_refresh_token,
    set_auth_cookies,
)

router = APIRouter(tags=["identity"])

SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]
MaybeCaller = Annotated[Principal | None, Depends(optional_principal)]
RefreshCookie = Annotated[str | None, Cookie(alias=REFRESH_COOKIE)]
CsrfCookie = Annotated[str | None, Cookie(alias=CSRF_COOKIE)]
CsrfHeader = Annotated[str | None, Header(alias="X-CSRF-Token")]


def _cleared_cookie_headers() -> list[tuple[str, str]]:
    """Set-Cookie headers that delete both auth cookies (attached to failed refreshes)."""
    probe = Response()
    clear_auth_cookies(probe)
    return [(k, v) for k, v in probe.headers.items() if k == "set-cookie"]


# --------------------------------------------------------------------------- /auth


@router.post("/auth/otp/request", status_code=202, response_model=OtpChallengeOut)
async def request_otp(body: OtpRequestIn, request: Request, sm: SM, principal: MaybeCaller) -> OtpChallengeOut:
    """Send a one-time code (API §10.1). Same answer whether or not the address has an account."""
    return await service.request_otp(
        sm,
        phone=body.phone or (body.identifier if body.channel == "PHONE" else None),
        email=body.identifier if body.channel == "EMAIL" else None,
        purpose=body.purpose,
        principal=principal,
        ip_hash=client_ip_hash(request),
    )


@router.post(
    "/auth/otp/verify",
    response_model=SignInOut | ReauthOut,
    dependencies=[Depends(rate_limit("otp_verify_ip"))],
)
async def verify_otp(
    body: OtpVerifyIn,
    response: Response,
    sm: SM,
    principal: MaybeCaller,
    user_agent: Annotated[str | None, Header()] = None,
    accept_language: Annotated[str | None, Header()] = None,
    x_client_type: Annotated[str | None, Header(alias="X-Client-Type")] = None,
) -> SignInOut | ReauthOut:
    """Exchange the code for a session and set the auth cookies (API §10.2).

    Mobile clients (X-Client-Type: mobile) also get the refresh token in the JSON body.
    """
    result = await service.verify_otp(
        sm,
        challenge_id=body.challenge_id,
        code=body.code,
        phone=body.phone,
        email=body.email,
        device_label=body.device_label,
        principal=principal,
        user_agent=user_agent,
        accept_language=accept_language,
    )
    if isinstance(result, ReauthOut):
        return result
    set_auth_cookies(response, result.session_id, result.secret or "", result.csrf)
    if x_client_type == "mobile" and result.secret is not None:
        result.body.refresh_token = format_refresh_token(result.session_id, result.secret)
    return result.body


@router.post("/auth/refresh", response_model=SignInOut)
async def refresh(
    request: Request,
    response: Response,
    sm: SM,
    cookie: RefreshCookie = None,
    csrf_cookie: CsrfCookie = None,
    csrf_header: CsrfHeader = None,
    body: Annotated[RefreshTokenIn | None, Body()] = None,
) -> SignInOut | JSONResponse:
    """Rotate the refresh cookie and return a new access token (API §4.4, §10.3).

    Accepts {"refresh_token": ...} in the JSON body for mobile clients (then no cookie/CSRF).
    """
    try:
        body_token = body.refresh_token if body else None
        result = await service.refresh(
            sm, cookie=cookie, csrf_cookie=csrf_cookie, csrf_header=csrf_header, body_token=body_token
        )
    except AuthRequired as exc:
        # A dead session: tell the browser to drop its cookies as well (API §4.4 row 4).
        correlation_id = getattr(request.state, "correlation_id", "") or ""
        failed = JSONResponse(
            status_code=exc.status, content=error_body(exc.code, exc.message, correlation_id, exc.fields)
        )
        for key, value in _cleared_cookie_headers():
            failed.headers.append(key, value)
        return failed
    if result.secret is not None:
        set_auth_cookies(response, result.session_id, result.secret, result.csrf)
    if body and body.refresh_token is not None and result.secret is not None:
        result.body.refresh_token = format_refresh_token(result.session_id, result.secret)
    return result.body


@router.post("/auth/sign-out", status_code=204)
async def sign_out(
    sm: SM,
    cookie: RefreshCookie = None,
    csrf_cookie: CsrfCookie = None,
    csrf_header: CsrfHeader = None,
    body: Annotated[RefreshTokenIn | None, Body()] = None,
) -> Response:
    """Revoke this device's session and clear the cookies (API §4.5, §10.4).

    Accepts {"refresh_token": ...} in the JSON body for mobile clients (then no cookie/CSRF).
    """
    body_token = body.refresh_token if body else None
    await service.sign_out(sm, cookie=cookie, csrf_cookie=csrf_cookie, csrf_header=csrf_header, body_token=body_token)
    done = Response(status_code=204)
    clear_auth_cookies(done)
    return done


# --------------------------------------------------------------------------- /me


@router.get("/me", response_model=MeOut)
async def get_me(sm: SM, principal: Caller) -> MeOut:
    """The caller's own account (API §10.5)."""
    return await service.get_me(sm, principal)


@router.patch("/me", response_model=MeOut)
async def patch_me(body: MePatchIn, sm: SM, principal: Caller) -> MeOut:
    """Change name and/or language (API §10.6)."""
    return await service.update_me(sm, principal, body)


@router.post("/me/capabilities/{capability}", status_code=201, response_model=CapabilityOut)
async def add_capability(
    capability: str,
    response: Response,
    sm: SM,
    principal: Caller,
    idem: Annotated[IdempotencyContext, Depends(idempotent("identity.add_capability"))],
    body: Annotated[CapabilityIn | None, Body()] = None,
) -> CapabilityOut:
    """Add the worker (`worker`) or hirer (`demand`) capability (API §10.7)."""
    status, out = await service.add_capability(sm, principal, capability, body, idem)
    response.status_code = status
    return out


@router.get("/me/sessions", response_model=SessionsOut)
async def list_sessions(sm: SM, principal: Caller) -> SessionsOut:
    """Devices signed in to this account (API §10.8)."""
    return await service.list_sessions(sm, principal)


@router.delete("/me/sessions/{session_id}", status_code=204)
async def revoke_session(session_id: uuid.UUID, sm: SM, principal: Caller) -> Response:
    """Sign out one device (API §10.9)."""
    await service.revoke_session(sm, principal, session_id)
    return Response(status_code=204)
