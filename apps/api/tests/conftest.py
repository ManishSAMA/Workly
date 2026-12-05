"""Shared fixtures for cross-cutting tests (Folder Structure §8).

Planned (added with the first database-backed tests): testcontainers PostGIS + MongoDB
(session scope), per-test rollback, frozen clock, authenticated clients per role.
Tests that need no database (architecture, middleware, error envelope) run without them.
"""

import hashlib
import random
import socket
from collections.abc import Iterator
from urllib.parse import urlparse

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings


def _postgres_reachable() -> bool:
    url = urlparse(settings.database_url.replace("+asyncpg", ""))
    try:
        with socket.create_connection((url.hostname or "localhost", url.port or 5432), timeout=1):
            return True
    except OSError:
        return False


requires_db = pytest.mark.skipif(
    not _postgres_reachable(), reason="PostgreSQL not reachable (start it with `docker compose up -d db`)"
)


@pytest.fixture
def api(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """A client for the real app against the local PostgreSQL (migrated with `alembic upgrade head`).

    - Cookies are not Secure (the test client talks plain HTTP).
    - OTP codes are echoed in `dev_code` so tests can sign in.
    - Each test gets its own fake client IP, so per-IP rate limits do not leak between tests.
    Tests use fresh random phone numbers instead of cleaning tables, so they can run against
    a database that also holds demo data.
    """
    monkeypatch.setattr(settings, "cookie_secure", False)
    monkeypatch.setattr(settings, "otp_mock_echo", True)
    # Never send real SMS from tests: .env may select the phone gateway for the demo.
    monkeypatch.setattr(settings, "otp_provider", "mock")
    from app.core import ratelimit
    from app.main import create_app
    from app.modules.identity import router as identity_router

    ip = f"10.{random.randint(0, 255)}.{random.randint(0, 255)}.{random.randint(1, 254)}"
    ip_hash = hashlib.sha256(f"test-ip:{ip}".encode()).hexdigest()
    monkeypatch.setattr(ratelimit, "client_ip_hash", lambda request: ip_hash)
    monkeypatch.setattr(identity_router, "client_ip_hash", lambda request: ip_hash)
    with TestClient(create_app(), base_url="http://testserver") as client:
        yield client


def random_phone() -> str:
    """A valid-looking Indian mobile number that is very unlikely to exist yet."""
    return f"+919{random.randint(0, 999_999_999):09d}"
