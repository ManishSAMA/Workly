"""Configuration, key rotation, body limits, email delivery, the socket sign-in and the job queue."""

import asyncio
import json
import smtplib
import uuid
from collections.abc import Iterator
from email.message import EmailMessage

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError
from starlette.websockets import WebSocketDisconnect

from app.core.config import Settings, settings
from app.core.errors import DependencyUnavailable
from app.core.security import decode_access_token, encode_access_token
from app.infra.email import smtp_sender
from tests.api.auth_helpers import run_sql
from tests.api.market_helpers import V1, person
from tests.conftest import requires_db

GOOD = {
    "env": "production",
    "otp_provider": "wati",
    "wati_api_key": "k",
    "wati_base_url": "https://example.com",
    "demo_reset_enabled": False,
    "cookie_secure": True,
    "otp_mock_echo": False,
    "jwt_signing_key": "a" * 40,
    "otp_pepper": "b" * 40,
    "phone_pepper": "c" * 40,
    "analytics_pepper": "d" * 40,
}


def test_production_starts_only_with_real_secrets() -> None:
    assert Settings(_env_file=None, **GOOD).is_production  # type: ignore[arg-type, call-arg]
    for name in ("jwt_signing_key", "otp_pepper", "phone_pepper", "analytics_pepper"):
        for bad in ("change-me-please-this-is-long-enough-to-pass", "short"):
            with pytest.raises(ValidationError, match=name.upper()):
                Settings(_env_file=None, **(GOOD | {name: bad}))  # type: ignore[arg-type, call-arg]


def test_key_rotation_keeps_running_sessions(monkeypatch: pytest.MonkeyPatch) -> None:
    token = encode_access_token({"sub": "x"})
    old_key = settings.jwt_signing_key.get_secret_value()
    old_id = settings.jwt_key_id
    monkeypatch.setattr(settings, "jwt_signing_key", SecretStr("n" * 40))
    monkeypatch.setattr(settings, "jwt_key_id", "k-new")
    with pytest.raises(Exception, match="unknown signing key"):
        decode_access_token(token)
    monkeypatch.setattr(settings, "jwt_previous_keys", f"{old_id}:{old_key}")
    assert decode_access_token(token)["sub"] == "x"


def test_chunked_body_over_the_limit_is_refused(api: TestClient) -> None:
    def chunks() -> Iterator[bytes]:
        for _ in range(20):
            yield b"x" * 100_000

    res = api.post(f"{V1}/auth/otp/request", content=chunks(), headers={"Content-Type": "application/json"})
    assert (res.status_code, res.json()["error"]["code"]) == (413, "PAYLOAD_TOO_LARGE")


def test_sign_in_email_is_sent_over_tls(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[object] = []

    class FakeSmtp:
        def __init__(self, host: str, port: int, timeout: float) -> None:
            calls.append((host, port))

        def __enter__(self) -> "FakeSmtp":
            return self

        def __exit__(self, *_: object) -> None: ...

        def starttls(self, context: object) -> None:
            calls.append("tls")

        def login(self, user: str, password: str) -> None:
            calls.append("login")

        def send_message(self, message: EmailMessage) -> None:
            calls.append(message)

    monkeypatch.setattr(smtplib, "SMTP", FakeSmtp)
    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    monkeypatch.setattr(settings, "smtp_user", "u")
    asyncio.run(smtp_sender.send_sign_in_code("a@example.com", "123456", "hi"))
    assert calls[:3] == [("mail.example.com", 587), "tls", "login"]
    message = calls[3]
    assert isinstance(message, EmailMessage)
    assert "123456" in message.get_content()
    assert "साइन-इन" in str(message["Subject"])


def test_email_failure_is_reported_not_hidden(monkeypatch: pytest.MonkeyPatch) -> None:
    def refuse(*_: object, **__: object) -> None:
        raise ConnectionRefusedError

    monkeypatch.setattr(smtplib, "SMTP", refuse)
    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    with pytest.raises(DependencyUnavailable):
        asyncio.run(smtp_sender.send_sign_in_code("a@example.com", "123456", "en"))
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "env", "production")
    with pytest.raises(DependencyUnavailable):
        asyncio.run(smtp_sender.send_sign_in_code("a@example.com", "123456", "en"))


@requires_db
def test_socket_signs_in_with_its_first_message(api: TestClient) -> None:
    p = person(api, "demand", "Asha Hirer")
    token = p.h["Authorization"].split(" ")[1]
    with api.websocket_connect(f"{V1}/ws") as ws:
        ws.send_text(json.dumps({"type": "auth", "token": token}))
        ws.send_text(json.dumps({"type": "duty", "on_duty": False}))
    with api.websocket_connect(f"{V1}/ws") as ws:
        ws.send_text(json.dumps({"type": "auth", "token": "nonsense"}))
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4401


@requires_db
def test_job_of_a_dead_worker_is_picked_up_again() -> None:
    from app.infra.db.engine import create_engine, create_sessionmaker
    from app.infra.jobsqueue.consumer import run_one_batch
    from app.infra.jobsqueue.registry import HANDLERS, HandlerSpec, JobContext

    kind, seen = f"test.{uuid.uuid4().hex}", []

    async def handler(payload: dict, ctx: JobContext) -> None:
        seen.append(ctx.attempt)

    HANDLERS[kind] = HandlerSpec(handler, 5, "voice")
    run_sql(
        "INSERT INTO background_jobs (id, queue, job_type, payload, status, attempts, locked_until) "
        "VALUES (:id, 'voice', :k, '{}', 'RUNNING', 1, now() - interval '1 minute')",
        {"id": uuid.uuid4(), "k": kind},
    )

    async def go() -> None:
        engine = create_engine()
        await run_one_batch(create_sessionmaker(engine), "voice", 10)
        await engine.dispose()

    try:
        asyncio.run(go())
    finally:
        del HANDLERS[kind]
    assert seen == [2]
