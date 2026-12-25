"""Fixed-window rate limits stored in PostgreSQL (API §7, SAD §19.11, DB D-10).

Two ways to use a limiter:

1. As a route dependency when the key is the caller's IP or user:
       _rl: Annotated[None, Depends(rate_limit("otp_verify_ip"))]
2. From a service when the key comes from the request body (e.g. a phone hash):
       await enforce(sessionmaker, "otp_request_phone", phone_hash_hex)

Counters are written in their OWN short transaction and committed at once, so an attempt
counts even when the use case later fails. Rate limiting never "fails open": if PostgreSQL
is down the request fails anyway.
"""

from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.core.errors import RateLimited
from app.core.security import hmac_sha256

# Limiter name -> list of (max requests, window in seconds). From API §7.
LIMITS: dict[str, list[tuple[int, int]]] = {
    "otp_request_phone": [(3, 15 * 60), (10, 24 * 3600)],
    "otp_request_ip": [(20, 3600)],
    "otp_resend": [(1, 30)],
    "otp_verify_ip": [(60, 3600)],
    "refresh": [(120, 3600)],  # one per page load and tab, so 30 threw busy people out
    "search": [(60, 60)],
    "job_create": [(10, 3600), (30, 24 * 3600)],
    "application_create": [(30, 3600)],
    "offer_create": [(30, 3600)],
    "contact_reveal": [(20, 3600)],
    "voice_extraction": [(5, 3600)],
    "upload": [(30, 3600)],
    "report_create": [(10, 24 * 3600)],
    "export": [(2, 24 * 3600)],
    "review_submit": [(30, 3600)],
    # Guesses of the 6-digit start code, per assignment: 1,000,000 codes at 10 per 15 min is years.
    "start_code": [(10, 15 * 60)],
    "beacon": [(120, 60)],
    "admin_phone_lookup": [(30, 3600)],
}

_UPSERT = text("""
INSERT INTO rate_limit_counters (bucket_key, window_start, count)
VALUES (:bucket, :window_start, 1)
ON CONFLICT (bucket_key, window_start) DO UPDATE SET count = rate_limit_counters.count + 1
RETURNING count
""")


def client_ip_hash(request: Request) -> str:
    """Keyed hash of the caller's IP. uvicorn's --proxy-headers already resolved X-Forwarded-For
    from Caddy, so request.client is the real client. Only the hash is ever stored."""
    ip = request.client.host if request.client else "unknown"
    return hmac_sha256(settings.otp_pepper.get_secret_value(), f"ip:{ip}").hex()


async def enforce(sm: async_sessionmaker[AsyncSession], limiter: str, key: str) -> int:
    """Count one request for `key` against every window of `limiter`.

    Returns:
        The smallest number of requests left across the windows (for RateLimit-Remaining).
    Raises:
        RateLimited(RATE_LIMITED): over any window; Retry-After says when that window resets.
    """
    return await enforce_many(sm, [(limiter, key)])


async def enforce_many(sm: async_sessionmaker[AsyncSession], checks: list[tuple[str, str]]) -> int:
    """Count one request against several limiters in one short transaction.

    The counters and failure order are the same as calling enforce() for each pair, but the
    database session and commit are shared. OTP request uses this for its IP, phone and resend
    checks, saving two round trips on the sign-in hot path.
    """
    now = datetime.now(UTC).timestamp()
    remaining = 1_000_000
    async with sm() as session, session.begin():
        for limiter, key in checks:
            for limit, window in LIMITS[limiter]:
                start = int(now // window) * window
                count = (
                    await session.execute(
                        _UPSERT,
                        {"bucket": f"{limiter}:{window}:{key}", "window_start": datetime.fromtimestamp(start, UTC)},
                    )
                ).scalar_one()
                if count > limit:
                    retry_after = max(1, int(start + window - now))
                    # The over-limit count and earlier checks are still committed, exactly as
                    # separate enforce() calls would leave them.
                    await session.commit()
                    raise RateLimited(
                        "RATE_LIMITED",
                        "Too many requests.",
                        fields={"limiter": limiter},
                        headers={"Retry-After": str(retry_after), "RateLimit-Remaining": "0"},
                    )
                remaining = min(remaining, limit - count)
    return remaining


def rate_limit(name: str, key: str = "ip") -> Callable[..., object]:
    """Route dependency for limiters keyed by client IP (`key="ip"`).

    User-keyed limiters are enforced from the service (it knows the principal)."""

    async def dependency(request: Request) -> None:
        await enforce(request.app.state.sessionmaker, name, client_ip_hash(request))

    dependency.__name__ = f"rate_limit_{name}"
    return dependency
