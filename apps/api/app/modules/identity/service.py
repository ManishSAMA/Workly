"""Use cases for identity: OTP sign-in, refresh, sign-out, /me, capabilities and sessions.

Each public function owns its transaction(s) and commits explicitly (SAD §6.4 rules 1–2).
Routers stay thin: they parse the request, call one function here and turn the result into
a response (cookies included). Error codes come from API §6.2 and §10.

Design notes worth knowing before you change anything:

- Anti-enumeration (SAD §19.6): `request_otp` behaves identically for known and unknown
  numbers, and suspended accounts are only reported at verify time.
- OTP attempts are counted and COMMITTED before the code is compared, so a wrong guess is
  never rolled back by a later error (API §10.2 rule 2).
- Refresh rotation (API §4.4): replaying the previous secret within 10 s is a second tab racing
  the first, so it gets a token without rotating again; after 10 s it is treated as theft and
  the whole session is revoked.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import text, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.core.errors import AuthRequired, Conflict, Forbidden, MalformedRequest, NotFound, ValidationFailed
from app.core.idempotency import IdempotencyContext, claim, request_hash, store
from app.core.ids import new_id
from app.core.ratelimit import enforce, enforce_many
from app.core.security import constant_time_equals
from app.infra.db.uow import UnitOfWork
from app.infra.email import send_sign_in_code
from app.infra.otp import get_otp_sender
from app.infra.otp.base import OtpSender
from app.modules.demand import public as demand_public
from app.modules.identity import repository as repo
from app.modules.identity import session_guard
from app.modules.identity.deps import Principal
from app.modules.identity.domain import (
    Capability,
    OtpPurpose,
    RevokedReason,
    UserStatus,
    capability_from_path,
    describe_user_agent,
    is_valid_display_name,
    locale_from_accept_language,
    normalise_email,
    normalise_indian_mobile,
)
from app.modules.identity.models import AuthSession, OtpChallenge, User, UserCapability
from app.modules.identity.schemas import (
    CapabilityIn,
    CapabilityOut,
    MeOut,
    MePatchIn,
    OtpChallengeOut,
    ReauthOut,
    SessionOut,
    SessionsOut,
    SessionUser,
    SignInOut,
)
from app.modules.identity.tokens import (
    create_access_token,
    csrf_ok,
    hash_email,
    hash_otp_code,
    hash_phone,
    hash_refresh_secret,
    new_csrf_token,
    new_otp_code,
    new_refresh_secret,
    parse_refresh_cookie,
    secret_matches,
)
from app.modules.privacy import public as privacy_public
from app.modules.verification import public as verification_public

log = structlog.get_logger("identity")

type Sessionmaker = async_sessionmaker[AsyncSession]

REFRESH_GRACE = timedelta(seconds=10)  # API §4.4: concurrent refresh from a second tab
USER_AGENT_MAX = 200  # auth_sessions.user_agent CHECK


@dataclass(frozen=True)
class IssuedSession:
    """What the router needs to answer a sign-in or refresh: the body and the cookie values.

    `secret` is None when the refresh cookie must stay unchanged (grace-period refresh).
    `csrf` is None when the existing CSRF cookie stays valid.
    """

    body: SignInOut
    session_id: uuid.UUID
    secret: str | None
    csrf: str | None


def _now() -> datetime:
    return datetime.now(UTC)


# ======================================================================= shared helpers


async def _token_for(session: AsyncSession, user_id: uuid.UUID, session_id: uuid.UUID) -> tuple[str, list[str], bool]:
    """Build a fresh access token from the user's current capabilities and admin flag."""
    caps = await repo.capabilities_of(session, user_id)
    admin = await repo.is_admin(session, user_id)
    return create_access_token(user_id, session_id, caps, admin), caps, admin


async def _session_user(
    session: AsyncSession, user: User, caps: list[str], admin: bool, *, is_new: bool
) -> SessionUser:
    return SessionUser(
        id=user.id,
        display_name=user.display_name,
        locale=user.locale,
        status=user.status,
        capabilities=caps,
        is_admin=admin,
        is_new=is_new,
        pending_consents=await privacy_public.pending_consents(session, user.id),
    )


async def _me(session: AsyncSession, user: User) -> MeOut:
    """The owner projection of the account (API §10.5).

    Every page load asks for /me, so its six facts come from one query instead of six: each round
    trip to the database is a network hop. It reads other modules' tables read-only; the answers
    must stay the same as their public helpers (workers/demand/privacy public.py).
    """
    row = (
        await session.execute(
            text(
                "SELECT "
                "ARRAY(SELECT capability FROM user_capabilities WHERE user_id = :uid ORDER BY capability) AS caps, "
                "EXISTS(SELECT 1 FROM admin_role_grants WHERE user_id = :uid AND revoked_at IS NULL) AS is_admin, "
                "EXISTS(SELECT 1 FROM worker_profiles WHERE user_id = :uid) AS has_worker, "
                "EXISTS(SELECT 1 FROM demand_profiles WHERE user_id = :uid) AS has_demand, "
                "ARRAY(SELECT DISTINCT ON (purpose) purpose || ':' || action FROM consent_records "
                "WHERE user_id = :uid AND purpose = ANY(:purposes) ORDER BY purpose, created_at DESC) AS consents, "
                "(SELECT scheduled_for FROM privacy_requests WHERE user_id = :uid AND kind = 'DELETION' "
                " AND status IN ('SUBMITTED','VERIFIED','IN_PROGRESS') LIMIT 1) AS deletion"
            ),
            {"uid": user.id, "purposes": list(privacy_public.REQUIRED_CONSENTS)},
        )
    ).one()
    granted = {c.split(":", 1)[0] for c in row.consents if c.endswith(":GRANT")}
    return MeOut(
        id=user.id,
        phone_e164=user.phone_e164 or "",
        email=user.email,
        display_name=user.display_name,
        locale=user.locale,
        status=user.status,
        capabilities=[str(c) for c in row.caps],
        is_admin=row.is_admin,
        has_worker_profile=row.has_worker,
        has_demand_profile=row.has_demand,
        pending_consents=[p for p in privacy_public.REQUIRED_CONSENTS if p not in granted],
        deletion_scheduled_for=row.deletion,
        version=user.version,
        created_at=user.created_at,
    )


async def _active_user(session: AsyncSession, principal: Principal, *, for_update: bool = False) -> User:
    """Load the caller and check their session and account are still usable (API §4.7).

    The access token alone cannot tell us the session was signed out or the account suspended
    in the last 15 minutes, so routes that touch the account check the database.

    Raises:
        AuthRequired(SESSION_REVOKED): the token's session was revoked or the account deleted.
        Forbidden(ACCOUNT_SUSPENDED): the account is suspended.
    """
    auth_session = await repo.get_session(session, principal.session_id)
    if auth_session is None or auth_session.revoked_at is not None or auth_session.user_id != principal.user_id:
        raise AuthRequired("SESSION_REVOKED")
    user = await repo.get_user(session, principal.user_id, for_update=for_update)
    if user is None or user.status == UserStatus.DELETED:
        raise AuthRequired("SESSION_REVOKED")
    if user.status == UserStatus.SUSPENDED:
        raise Forbidden("ACCOUNT_SUSPENDED")
    return user


# ======================================================================= OTP request


async def request_otp(
    sm: Sessionmaker,
    *,
    phone: str | None,
    email: str | None = None,
    purpose: str,
    principal: Principal | None,
    ip_hash: str,
    sender: OtpSender | None = None,
) -> OtpChallengeOut:
    """Send a 6-digit code for sign-in or step-up (API §10.1, AUTH-001/002/009).

    Args:
        phone: any common Indian format (SIGN_IN); must be None for REAUTH and for EMAIL.
        email: normalised email address for the EMAIL channel (mobile apps).
        purpose: "SIGN_IN" or "REAUTH".
        principal: the caller when a bearer token was sent (required for REAUTH).
        ip_hash: keyed hash of the client IP, for the per-IP limit.
        sender: OTP delivery; defaults to the configured provider (phone channel only).

    Returns:
        The challenge id and timings; `dev_code` only when OTP_MOCK_ECHO=true.

    Raises:
        ValidationFailed(VALIDATION_FAILED): phone missing or not an Indian mobile number.
        MalformedRequest(MALFORMED_REQUEST): phone sent with REAUTH.
        AuthRequired(AUTH_REQUIRED): REAUTH without a bearer token.
        RateLimited(RATE_LIMITED): otp_request_ip, otp_request_phone or otp_resend exceeded.

    Side effects:
        Inserts otp_challenges (committed), then delivers the code outside the transaction.
    """
    locale = "en"
    e164: str | None = None
    address: str | None = None  # phone E.164 or normalised email: delivery target + limit key
    if purpose == OtpPurpose.REAUTH:
        if principal is None:
            raise AuthRequired("AUTH_REQUIRED")
        if phone is not None or email is not None:
            raise MalformedRequest("MALFORMED_REQUEST", fields={"phone": "UNKNOWN_FIELD"})
        async with sm() as session:
            user = await _active_user(session, principal)
        if not user.phone_e164 and not user.email:
            raise AuthRequired("SESSION_REVOKED")
        locale = user.locale
        if user.phone_e164:
            e164, address = user.phone_e164, user.phone_e164
        else:
            address = user.email
    elif email is not None:
        normalised_email = normalise_email(email)
        if normalised_email is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"email": "INVALID_FORMAT"})
        address = normalised_email
        async with sm() as session:  # only to write the email in the user's language
            known = await repo.get_user_by_email(session, address)
        locale = known.locale if known else "en"
    else:
        if phone is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"phone": "REQUIRED"})
        normalised = normalise_indian_mobile(phone)
        if normalised is None:
            raise ValidationFailed("VALIDATION_FAILED", fields={"phone": "INVALID_FORMAT"})
        e164, address = normalised, normalised

    phone_hash = hash_phone(e164) if e164 else None
    limit_key = phone_hash.hex() if phone_hash else f"email:{address}"
    await enforce_many(
        sm,
        [("otp_request_ip", ip_hash), ("otp_request_phone", limit_key), ("otp_resend", limit_key)],
    )

    code = new_otp_code()
    challenge_id = new_id()
    async with UnitOfWork(sm) as uow:
        if purpose == OtpPurpose.SIGN_IN and e164 is not None:
            # Only to send the SMS in the user's language; the response does not change.
            existing = await repo.get_user_by_phone_hash(uow.session, phone_hash)  # type: ignore[arg-type]
            locale = existing.locale if existing else "en"
        uow.session.add(
            OtpChallenge(
                id=challenge_id,
                phone_hash=phone_hash,
                email=None if e164 else address,
                code_hash=hash_otp_code(challenge_id, code),
                purpose=purpose,
                expires_at=_now() + timedelta(seconds=settings.otp_ttl_seconds),
                ip_hash=bytes.fromhex(ip_hash),
            )
        )
        await uow.commit()

    # External call after the commit (API §10.1 rule 5). If it fails the challenge row stays;
    # the client simply requests a new code.
    if e164 is not None:
        await (sender or get_otp_sender()).send(e164, code, locale)
    else:
        await send_sign_in_code(address or "", code, locale)

    return OtpChallengeOut(
        challenge_id=challenge_id,
        expires_in_seconds=settings.otp_ttl_seconds,
        resend_after_seconds=settings.otp_resend_cooldown_seconds,
        dev_code=code if settings.otp_mock_echo else None,
    )


# ======================================================================= OTP verify


async def verify_otp(
    sm: Sessionmaker,
    *,
    challenge_id: uuid.UUID,
    code: str,
    phone: str | None,
    email: str | None = None,
    device_label: str | None,
    principal: Principal | None,
    user_agent: str | None,
    accept_language: str | None,
) -> IssuedSession | ReauthOut:
    """Exchange a code for a session (SIGN_IN) or refresh recent_auth_at (REAUTH) (API §10.2).

    Raises:
        AuthRequired(OTP_INVALID): unknown, consumed, expired or exhausted challenge, wrong code,
            or (SIGN_IN) a phone that does not match the challenge. One code for all on purpose.
        AuthRequired(AUTH_REQUIRED): REAUTH challenge without the bearer token of its owner.
        Forbidden(ACCOUNT_SUSPENDED): the account is suspended; no session is created.

    Side effects:
        Increments attempts (committed even on failure); on success consumes the challenge and
        creates users + verification_records (first sign-in) and auth_sessions.
    """
    now = _now()
    async with UnitOfWork(sm) as uow:
        s = uow.session
        challenge = await repo.get_challenge_for_update(s, challenge_id)
        if (
            challenge is None
            or challenge.consumed_at is not None
            or challenge.expires_at <= now
            or challenge.attempts >= settings.otp_max_attempts
        ):
            raise AuthRequired("OTP_INVALID")

        challenge.attempts += 1
        code_ok = secret_matches_code(challenge, code)
        e164 = normalise_indian_mobile(phone) if phone else None
        given_email = normalise_email(email) if email else None
        if challenge.email is not None:  # EMAIL channel challenge
            identifier_ok = challenge.purpose == OtpPurpose.REAUTH or given_email == challenge.email
        else:
            identifier_ok = challenge.purpose == OtpPurpose.REAUTH or (
                e164 is not None and hash_phone(e164) == challenge.phone_hash
            )
        if not (code_ok and identifier_ok):
            await uow.commit()  # the attempt counts (API §10.2 rule 2)
            raise AuthRequired("OTP_INVALID")

        challenge.consumed_at = now

        # ---------------------------------------------------------------- REAUTH (step-up)
        if challenge.purpose == OtpPurpose.REAUTH:
            if principal is None:
                await uow.rollback()
                raise AuthRequired("AUTH_REQUIRED")
            user = await _active_user(s, principal)
            owned = (
                user.email is not None and challenge.email is not None and user.email.lower() == challenge.email.lower()
            ) or (user.phone_hash is not None and user.phone_hash == challenge.phone_hash)
            if not owned:
                await uow.rollback()
                raise AuthRequired("AUTH_REQUIRED")
            await s.execute(
                update(AuthSession).where(AuthSession.id == principal.session_id).values(recent_auth_at=now)
            )
            await uow.commit()
            return ReauthOut(recent_auth_until=now + timedelta(seconds=settings.recent_auth_seconds))

        # ---------------------------------------------------------------- SIGN_IN
        if challenge.email is not None:
            assert given_email is not None
            found = await repo.get_user_by_email(s, given_email)
            is_new = found is None
            if found is None:
                user = User(
                    id=new_id(),
                    phone_e164=None,
                    email=given_email,
                    phone_hash=hash_email(given_email),
                    locale=locale_from_accept_language(accept_language),
                    status=UserStatus.ACTIVE,
                    email_verified_at=now,
                )
                s.add(user)
                await s.flush()
            else:
                user = found
            if not is_new and user.email_verified_at is None:
                user.email_verified_at = now
        else:
            assert e164 is not None
            found = await repo.get_user_by_phone_hash(s, challenge.phone_hash)  # type: ignore[arg-type]
            is_new = found is None
            if found is None:
                user = User(
                    id=new_id(),
                    phone_e164=e164,
                    phone_hash=challenge.phone_hash,
                    locale=locale_from_accept_language(accept_language),
                    status=UserStatus.ACTIVE,
                    phone_verified_at=now,
                )
                s.add(user)
                await s.flush()
                await verification_public.record_phone_verified(s, user.id)
            else:
                user = found
            if not is_new and user.phone_verified_at is None:
                user.phone_verified_at = now
                await verification_public.record_phone_verified(s, user.id)
        if not is_new and user.status == UserStatus.SUSPENDED:
            await uow.commit()  # keep the consumed challenge and the attempt
            raise Forbidden("ACCOUNT_SUSPENDED")

        secret = new_refresh_secret()
        label = device_label or user_agent
        auth_session = AuthSession(
            id=new_id(),
            user_id=user.id,
            current_hash=hash_refresh_secret(secret),
            user_agent=label[:USER_AGENT_MAX] if label else None,
            last_used_at=now,
            absolute_expiry=now + timedelta(days=settings.refresh_absolute_days),
            recent_auth_at=now,
        )
        s.add(auth_session)
        await s.flush()

        token, caps, admin = await _token_for(s, user.id, auth_session.id)
        if admin:
            # TODO(audit module): audit.record("admin.sign_in", ...) once audit is implemented.
            log.info("admin_sign_in", user_id=str(user.id))
        body = SignInOut(
            access_token=token,
            expires_in=settings.access_token_ttl_seconds,
            user=await _session_user(s, user, caps, admin, is_new=is_new),
        )
        await uow.commit()

    return IssuedSession(body=body, session_id=auth_session.id, secret=secret, csrf=new_csrf_token())


def secret_matches_code(challenge: OtpChallenge, code: str) -> bool:
    """Constant-time comparison of HMAC(OTP_PEPPER, challenge_id || code) with the stored hash."""
    return constant_time_equals(hash_otp_code(challenge.id, code), challenge.code_hash)


# ======================================================================= refresh and sign-out


async def refresh(
    sm: Sessionmaker,
    *,
    cookie: str | None,
    csrf_cookie: str | None,
    csrf_header: str | None,
    body_token: str | None = None,
) -> IssuedSession:
    """Rotate the refresh secret and issue a new access token (API §4.4, §10.3, AUTH-003).

    Mobile apps (no cookies) send the refresh token in the JSON body; that skips the CSRF check.

    Raises:
        Forbidden(CSRF_FAILED): X-CSRF-Token missing or different from the workly_csrf cookie.
        AuthRequired(SESSION_EXPIRED): no cookie, unknown session, idle > 7 days, past absolute expiry.
        AuthRequired(SESSION_REVOKED): signed out, or an old secret replayed after the grace period.
        Forbidden(ACCOUNT_SUSPENDED): the account is suspended.
        RateLimited(RATE_LIMITED): more than 120 refreshes an hour on this session.
    """
    if body_token is not None:
        parsed = parse_refresh_cookie(body_token)
    else:
        if not csrf_ok(csrf_cookie, csrf_header):
            raise Forbidden("CSRF_FAILED")
        parsed = parse_refresh_cookie(cookie)
    if parsed is None:
        raise AuthRequired("SESSION_EXPIRED")
    sid, secret = parsed
    await enforce(sm, "refresh", str(sid))

    now = _now()
    async with UnitOfWork(sm) as uow:
        s = uow.session
        auth_session = await repo.get_session(s, sid, for_update=True)
        if auth_session is None:
            raise AuthRequired("SESSION_EXPIRED")
        if auth_session.revoked_at is not None:
            raise AuthRequired("SESSION_REVOKED")
        idle_limit = auth_session.last_used_at + timedelta(days=settings.refresh_idle_days)
        if auth_session.absolute_expiry <= now or idle_limit <= now:
            auth_session.revoked_at, auth_session.revoked_reason = now, RevokedReason.EXPIRED
            await uow.commit()
            raise AuthRequired("SESSION_EXPIRED")

        new_secret: str | None
        if secret_matches(secret, auth_session.current_hash):
            new_secret = new_refresh_secret()
            auth_session.previous_hash = auth_session.current_hash
            auth_session.current_hash = hash_refresh_secret(new_secret)
            auth_session.rotated_at = now
        elif secret_matches(secret, auth_session.previous_hash):
            if auth_session.rotated_at is not None and now - auth_session.rotated_at <= REFRESH_GRACE:
                new_secret = None  # second tab raced the first: token only, cookie unchanged
            else:
                auth_session.revoked_at, auth_session.revoked_reason = now, RevokedReason.ROTATION_REUSE
                await uow.commit()
                # TODO(audit module): audit.record("security.refresh_reuse", ...).
                log.warning("refresh_reuse_detected", session_id=str(sid))
                raise AuthRequired("SESSION_REVOKED")
        else:
            raise AuthRequired("SESSION_REVOKED")  # forged or very old cookie; nothing to revoke

        user = await repo.get_user(s, auth_session.user_id)
        if user is None or user.status == UserStatus.DELETED:
            raise AuthRequired("SESSION_REVOKED")
        if user.status == UserStatus.SUSPENDED:
            raise Forbidden("ACCOUNT_SUSPENDED")

        auth_session.last_used_at = now
        token, caps, admin = await _token_for(s, user.id, sid)
        body = SignInOut(
            access_token=token,
            expires_in=settings.access_token_ttl_seconds,
            user=await _session_user(s, user, caps, admin, is_new=False),
        )
        await uow.commit()
    return IssuedSession(body=body, session_id=sid, secret=new_secret, csrf=None)


async def sign_out(
    sm: Sessionmaker,
    *,
    cookie: str | None,
    csrf_cookie: str | None,
    csrf_header: str | None,
    body_token: str | None = None,
) -> None:
    """Revoke the cookie's session (API §4.5, §10.4, AUTH-004). Always succeeds once CSRF passes.

    Mobile apps send the refresh token in the JSON body instead of the cookie (no CSRF needed).

    Raises:
        Forbidden(CSRF_FAILED): X-CSRF-Token missing or different from the workly_csrf cookie.
    """
    if body_token is not None:
        parsed = parse_refresh_cookie(body_token)
    else:
        if not csrf_ok(csrf_cookie, csrf_header):
            raise Forbidden("CSRF_FAILED")
        parsed = parse_refresh_cookie(cookie)
    if parsed is None:
        return
    sid, secret = parsed
    async with UnitOfWork(sm) as uow:
        auth_session = await repo.get_session(uow.session, sid, for_update=True)
        # Only the holder of a current or previous secret may end the session.
        if auth_session and (
            secret_matches(secret, auth_session.current_hash) or secret_matches(secret, auth_session.previous_hash)
        ):
            await repo.revoke_session(uow.session, sid, RevokedReason.SIGN_OUT, _now())
        await uow.commit()
    if auth_session:
        session_guard.forget(auth_session.user_id)


# ======================================================================= /me


async def get_me(sm: Sessionmaker, principal: Principal) -> MeOut:
    """The caller's own account (API §10.5, AUTH-005/006)."""
    async with sm() as session:
        user = await _active_user(session, principal)
        return await _me(session, user)


async def update_me(sm: Sessionmaker, principal: Principal, body: MePatchIn) -> MeOut:
    """Change display name and/or language (API §10.6, AUTH-006).

    Raises:
        ValidationFailed(VALIDATION_FAILED): nothing to change, or a name with digits/symbols.
        Conflict(STALE_VERSION): `expected_version` is not the current version.
    """
    if body.display_name is None and body.locale is None:
        raise ValidationFailed("VALIDATION_FAILED", fields={"_": "REQUIRED"})
    if body.display_name is not None and not is_valid_display_name(body.display_name):
        raise ValidationFailed("VALIDATION_FAILED", fields={"display_name": "INVALID_FORMAT"})

    async with UnitOfWork(sm) as uow:
        user = await _active_user(uow.session, principal, for_update=True)
        if user.version != body.expected_version:
            raise Conflict("STALE_VERSION", fields={"current_version": user.version})
        if body.display_name is not None:
            user.display_name = body.display_name
        if body.locale is not None:
            user.locale = body.locale
        user.version += 1
        user.updated_at = _now()
        await uow.session.flush()
        me = await _me(uow.session, user)
        await uow.commit()
    return me


async def add_capability(
    sm: Sessionmaker,
    principal: Principal,
    capability_path: str,
    body: CapabilityIn | None,
    idem: IdempotencyContext,
) -> tuple[int, CapabilityOut]:
    """Add the WORKER or DEMAND capability (API §10.7, AUTH-005).

    Returns:
        (201, out) when added; (200, out) when already held or when replaying the same key.
        `out.access_token` is always freshly minted, because the caller's token is now stale.

    Raises:
        NotFound(NOT_FOUND): path is not `worker` or `demand`.
        MalformedRequest(MALFORMED_REQUEST): a body was sent for `worker`.
        ValidationFailed(PROFILE_INCOMPLETE): no display name to use (fields.display_name = REQUIRED).
        Conflict(IDEMPOTENCY_KEY_REUSED / IDEMPOTENCY_IN_PROGRESS): see API §3.7.
    """
    cap = capability_from_path(capability_path)
    if cap is None:
        raise NotFound("NOT_FOUND")
    if cap == Capability.WORKER and body is not None:
        raise MalformedRequest("MALFORMED_REQUEST", fields={"body": "UNKNOWN_FIELD"})

    body_dict: dict[str, Any] = body.model_dump() if body else {}
    async with UnitOfWork(sm) as uow:
        s = uow.session
        user = await _active_user(s, principal, for_update=True)
        replay = await claim(s, user.id, idem, request_hash(cap.value, body_dict))
        if replay is not None:
            status = replay.status
        else:
            held = cap.value in await repo.capabilities_of(s, user.id)
            if held:
                status = 200
            else:
                name = (body.demand_display_name if body else None) or user.display_name
                if not name:
                    raise ValidationFailed("PROFILE_INCOMPLETE", fields={"display_name": "REQUIRED"})
                s.add(UserCapability(user_id=user.id, capability=cap.value))
                if cap == Capability.DEMAND:
                    await demand_public.create_default_profile(
                        s,
                        user.id,
                        display_name=name,
                        account_kind=body.account_kind if body else "HOUSEHOLD",
                        business_name=body.business_name if body else None,
                    )
                await s.flush()
                status = 201
            # Store the status only: the response is rebuilt so a replay gets a fresh token.
            await store(s, user.id, idem, status, {"capability": cap.value})

        token, _caps, _admin = await _token_for(s, user.id, principal.session_id)
        out = CapabilityOut(me=await _me(s, user), access_token=token, expires_in=settings.access_token_ttl_seconds)
        await uow.commit()
    return status, out


# ======================================================================= sessions


async def list_sessions(sm: Sessionmaker, principal: Principal) -> SessionsOut:
    """Active sessions of the caller, current one flagged (API §10.8, AUTH-004)."""
    async with sm() as session:
        await _active_user(session, principal)
        rows = await repo.active_sessions(session, principal.user_id, _now())
    return SessionsOut(
        items=[
            SessionOut(
                id=r.id,
                device_label=describe_user_agent(r.user_agent),
                created_at=r.created_at,
                last_used_at=r.last_used_at,
                is_current=r.id == principal.session_id,
            )
            for r in rows
        ]
    )


async def revoke_session(sm: Sessionmaker, principal: Principal, session_id: uuid.UUID) -> None:
    """Sign out one device (API §10.9, AUTH-004).

    Raises:
        NotFound(SESSION_NOT_FOUND): not the caller's session, or already revoked.
    """
    async with UnitOfWork(sm) as uow:
        await _active_user(uow.session, principal)
        target = await repo.get_session(uow.session, session_id, for_update=True)
        if target is None or target.user_id != principal.user_id or target.revoked_at is not None:
            raise NotFound("SESSION_NOT_FOUND")
        await repo.revoke_session(uow.session, session_id, RevokedReason.SIGN_OUT, _now())
        await uow.commit()
    session_guard.forget(principal.user_id)
