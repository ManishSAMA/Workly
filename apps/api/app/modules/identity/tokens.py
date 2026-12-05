"""Access tokens, refresh secrets, OTP codes and the auth cookies (API §4.1, SAD §13.13).

- Access token: HS256 JWT, 15 minutes, kept in browser memory only.
- Refresh token: cookie `workly_rt` = "<session id>.<random secret>", HttpOnly, path-scoped to
  /api/v1/auth so no other endpoint can be driven by the cookie. The database stores only
  SHA-256 of the secret.
- CSRF token: cookie `workly_csrf`, readable by JavaScript and sent back as X-CSRF-Token on
  refresh and sign-out (double-submit check).
"""

import secrets
import uuid

from fastapi import Response

from app.core.config import settings
from app.core.security import constant_time_equals, encode_access_token, hmac_sha256, sha256

REFRESH_COOKIE = "workly_rt"
CSRF_COOKIE = "workly_csrf"
REFRESH_COOKIE_PATH = "/api/v1/auth"
COOKIE_MAX_AGE = 30 * 24 * 3600  # matches REFRESH_ABSOLUTE_DAYS = 30


# ------------------------------------------------------------------ access tokens


def create_access_token(user_id: uuid.UUID, session_id: uuid.UUID, caps: list[str], is_admin: bool) -> str:
    """Sign an access token. Claims: sub, sid, caps, adm, jti (+ iat, exp added by the codec)."""
    return encode_access_token(
        {
            "sub": str(user_id),
            "sid": str(session_id),
            "caps": sorted(caps),
            "adm": is_admin,
            "jti": secrets.token_hex(8),
        }
    )


# ------------------------------------------------------------------ refresh secrets


def new_refresh_secret() -> str:
    """256 random bits, URL-safe."""
    return secrets.token_urlsafe(32)


def hash_refresh_secret(secret: str) -> bytes:
    return sha256(secret)


def parse_refresh_cookie(value: str | None) -> tuple[uuid.UUID, str] | None:
    """Split "<sid>.<secret>". Returns None for anything malformed."""
    if not value or "." not in value:
        return None
    sid, secret = value.split(".", 1)
    try:
        return uuid.UUID(sid), secret
    except ValueError:
        return None


def secret_matches(secret: str, stored_hash: bytes | None) -> bool:
    return stored_hash is not None and constant_time_equals(hash_refresh_secret(secret), stored_hash)


# ------------------------------------------------------------------ OTP codes and phone hashes


def new_otp_code() -> str:
    """Six random digits, zero-padded."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp_code(challenge_id: uuid.UUID, code: str) -> bytes:
    """HMAC(OTP_PEPPER, challenge_id || code): a stolen table cannot be brute-forced offline."""
    return hmac_sha256(settings.otp_pepper.get_secret_value(), f"{challenge_id}{code}")


def hash_phone(phone_e164: str) -> bytes:
    """HMAC(PHONE_PEPPER, e164): lets us find a user and rate-limit without reading the phone."""
    return hmac_sha256(settings.phone_pepper.get_secret_value(), phone_e164)


def hash_email(email: str) -> bytes:
    """Synthetic phone_hash for email-only users: HMAC(PHONE_PEPPER, "mailto:"+email).

    Keeps the users_phone_hash_key unique index and the per-number rate limits working for
    accounts that have no phone number.
    """
    return hmac_sha256(settings.phone_pepper.get_secret_value(), f"mailto:{email.strip().lower()}")


def format_refresh_token(session_id: uuid.UUID, secret: str) -> str:
    """The mobile refresh token: same "sid.secret" shape as the cookie value."""
    return f"{session_id}.{secret}"


# ------------------------------------------------------------------ cookies


def set_auth_cookies(response: Response, session_id: uuid.UUID, secret: str, csrf: str | None) -> None:
    """Set the refresh cookie, and the CSRF cookie when a new one was issued."""
    response.set_cookie(
        REFRESH_COOKIE,
        f"{session_id}.{secret}",
        max_age=COOKIE_MAX_AGE,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )
    if csrf is not None:
        response.set_cookie(
            CSRF_COOKIE,
            csrf,
            max_age=COOKIE_MAX_AGE,
            path="/",
            httponly=False,
            secure=settings.cookie_secure,
            samesite="lax",
        )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(
        REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, secure=settings.cookie_secure, httponly=True, samesite="lax"
    )
    response.delete_cookie(CSRF_COOKIE, path="/", secure=settings.cookie_secure, samesite="lax")


def new_csrf_token() -> str:
    return secrets.token_urlsafe(16)


def csrf_ok(cookie_value: str | None, header_value: str | None) -> bool:
    """Double-submit check: the header must equal the cookie (API §4.4)."""
    if not cookie_value or not header_value:
        return False
    return constant_time_equals(cookie_value.encode(), header_value.encode())
