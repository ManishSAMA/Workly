"""Token and hashing helpers (SAD §19.10). No business rules; identity/tokens.py builds on these."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

from app.core.config import settings

ALGORITHM = "HS256"


def encode_access_token(claims: dict[str, Any], ttl_seconds: int | None = None) -> str:
    """Sign a short-lived access JWT. `claims` must include `sub` (user id) and `sid` (session id)."""
    now = datetime.now(UTC)
    payload = {**claims, "iat": now, "exp": now + timedelta(seconds=ttl_seconds or settings.access_token_ttl_seconds)}
    return jwt.encode(
        payload, settings.jwt_signing_key.get_secret_value(), algorithm=ALGORITHM, headers={"kid": settings.jwt_key_id}
    )


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify signature and expiry. Raises jwt.PyJWTError on any problem.

    The token's `kid` header picks the key, so tokens signed just before a key rotation stay valid.
    """
    key = settings.jwt_verification_keys.get(jwt.get_unverified_header(token).get("kid", ""))
    if key is None:
        raise jwt.InvalidTokenError("unknown signing key")
    return jwt.decode(token, key, algorithms=[ALGORITHM])


def hmac_sha256(pepper: str, value: str) -> bytes:
    """Keyed hash used for phone numbers, OTP codes and analytics pseudonyms."""
    return hmac.new(pepper.encode(), value.encode(), hashlib.sha256).digest()


def sha256(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


def constant_time_equals(a: bytes, b: bytes) -> bool:
    """Compare secrets without leaking timing information."""
    return hmac.compare_digest(a, b)
