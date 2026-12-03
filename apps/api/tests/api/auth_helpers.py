"""Small helpers shared by the auth API tests."""

from typing import Any

from fastapi.testclient import TestClient

from app.modules.identity.tokens import CSRF_COOKIE


def request_code(api: TestClient, phone: str) -> dict[str, Any]:
    res = api.post("/api/v1/auth/otp/request", json={"phone": phone})
    assert res.status_code == 202, res.text
    body: dict[str, Any] = res.json()
    return body


def sign_in(api: TestClient, phone: str, **headers: str) -> dict[str, Any]:
    """Request + verify. Leaves the refresh and CSRF cookies in the client's cookie jar.

    Clears the resend cooldown first, so a test can sign the same phone in twice in a row."""
    skip_resend_cooldown(phone)
    challenge = request_code(api, phone)
    res = api.post(
        "/api/v1/auth/otp/verify",
        json={"challenge_id": challenge["challenge_id"], "code": challenge["dev_code"], "phone": phone},
        headers=headers,
    )
    assert res.status_code == 200, res.text
    body: dict[str, Any] = res.json()
    return body


def csrf(api: TestClient) -> dict[str, str]:
    return {"X-CSRF-Token": api.cookies.get(CSRF_COOKIE) or ""}


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def run_sql(sql: str, params: dict[str, Any]) -> None:
    """Run one statement against the test database (used to fast-forward time-based rules)."""
    import asyncio

    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import create_async_engine

    from app.core.config import settings

    async def run() -> None:
        engine = create_async_engine(settings.database_url)
        async with engine.begin() as conn:
            await conn.execute(text(sql), params)
        await engine.dispose()

    asyncio.run(run())


def skip_resend_cooldown(phone: str) -> None:
    """Forget the 30-second resend counter for `phone`, as if 30 s had passed."""
    from app.modules.identity.domain import normalise_indian_mobile
    from app.modules.identity.tokens import hash_phone

    e164 = normalise_indian_mobile(phone) or phone
    run_sql("DELETE FROM rate_limit_counters WHERE bucket_key = :k", {"k": f"otp_resend:30:{hash_phone(e164).hex()}"})
