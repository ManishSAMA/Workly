"""WhatsApp OTP delivery: payload shape, language selection, and failure handling."""

from typing import Any

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import settings
from app.core.errors import DependencyUnavailable
from app.infra.otp.wati_sender import WatiOtpSender
from app.infra.otp.whatsapp_sender import WhatsAppOtpSender


class FakeResponse:
    status_code = 202

    def raise_for_status(self) -> None:
        return None


class FakeClient:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def post(
        self,
        url: str,
        json: dict[str, Any],
        headers: dict[str, str],
        params: dict[str, str] | None = None,
    ) -> FakeResponse:
        self.calls.append({"url": url, "json": json, "headers": headers, "params": params})
        return FakeResponse()


class FailingClient:
    async def post(
        self,
        url: str,
        json: dict[str, Any],
        headers: dict[str, str],
        params: dict[str, str] | None = None,
    ) -> FakeResponse:
        raise httpx.ConnectError("WhatsApp is unreachable")


def configure_whatsapp(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "whatsapp_access_token", SecretStr("test-token"))
    monkeypatch.setattr(settings, "whatsapp_phone_number_id", "phone-number-id")
    monkeypatch.setattr(settings, "whatsapp_api_base", "https://graph.facebook.com")
    monkeypatch.setattr(settings, "whatsapp_api_version", "v21.0")
    monkeypatch.setattr(settings, "whatsapp_otp_template_name", "workly_otp")
    monkeypatch.setattr(settings, "whatsapp_otp_template_language", "en_US")
    monkeypatch.setattr(settings, "whatsapp_otp_template_language_hi", "hi")


async def test_whatsapp_sender_posts_template_otp(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_whatsapp(monkeypatch)
    client = FakeClient()
    sender = WhatsAppOtpSender(client=client)  # type: ignore[arg-type]

    await sender.send("+919876543210", "123456", "hi")

    assert len(client.calls) == 1
    call = client.calls[0]
    assert call["url"] == "https://graph.facebook.com/v21.0/phone-number-id/messages"
    assert call["headers"] == {"Authorization": "Bearer test-token"}
    assert call["json"] == {
        "messaging_product": "whatsapp",
        "to": "919876543210",
        "type": "template",
        "template": {
            "name": "workly_otp",
            "language": {"code": "hi"},
            "components": [{"type": "body", "parameters": [{"type": "text", "text": "123456"}]}],
        },
    }


async def test_whatsapp_sender_uses_english_template_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_whatsapp(monkeypatch)
    client = FakeClient()
    sender = WhatsAppOtpSender(client=client)  # type: ignore[arg-type]

    await sender.send("+919876543210", "123456", "en")

    template = client.calls[0]["json"]["template"]
    assert template["language"] == {"code": "en_US"}


async def test_whatsapp_sender_failure_does_not_expose_code(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_whatsapp(monkeypatch)
    sender = WhatsAppOtpSender(client=FailingClient())  # type: ignore[arg-type]

    with pytest.raises(DependencyUnavailable, match="WhatsApp OTP delivery failed") as exc_info:
        await sender.send("+919876543210", "123456", "en")

    assert "123456" not in str(exc_info.value)
    assert "test-token" not in str(exc_info.value)


def configure_wati(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "wati_api_key", SecretStr("wati-key"))
    monkeypatch.setattr(settings, "wati_base_url", "https://live-mt-server.wati.io")
    monkeypatch.setattr(settings, "wati_otp_template_name", "workly_otp")
    monkeypatch.setattr(settings, "wati_broadcast_name", "workly_otp")
    monkeypatch.setattr(settings, "wati_otp_parameter_name", "otp")
    monkeypatch.setattr(settings, "wati_channel_number", "")


async def test_wati_sender_posts_template_otp(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_wati(monkeypatch)
    client = FakeClient()
    sender = WatiOtpSender(client=client)  # type: ignore[arg-type]

    await sender.send("+919876543210", "123456", "en")

    assert len(client.calls) == 1
    call = client.calls[0]
    assert call["url"] == "https://live-mt-server.wati.io/api/v1/sendTemplateMessage"
    assert call["params"] == {"whatsappNumber": "919876543210"}
    assert call["headers"] == {"Authorization": "Bearer wati-key"}
    assert call["json"] == {
        "template_name": "workly_otp",
        "broadcast_name": "workly_otp",
        "parameters": [{"name": "otp", "value": "123456"}],
    }


async def test_wati_sender_failure_does_not_expose_code(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_wati(monkeypatch)
    sender = WatiOtpSender(client=FailingClient())  # type: ignore[arg-type]

    with pytest.raises(DependencyUnavailable, match="WATI OTP delivery failed") as exc_info:
        await sender.send("+919876543210", "123456", "en")

    assert "123456" not in str(exc_info.value)
    assert "wati-key" not in str(exc_info.value)


async def test_wati_sender_uses_v3_when_base_url_is_v3(monkeypatch: pytest.MonkeyPatch) -> None:
    configure_wati(monkeypatch)
    monkeypatch.setattr(settings, "wati_base_url", "https://live-mt-server.wati.io/api/ext/v3")
    client = FakeClient()
    sender = WatiOtpSender(client=client)  # type: ignore[arg-type]

    await sender.send("+919876543210", "123456", "en")

    call = client.calls[0]
    assert call["url"] == "https://live-mt-server.wati.io/api/ext/v3/messageTemplates/send"
    assert call["params"] is None
    assert call["json"] == {
        "template_name": "workly_otp",
        "broadcast_name": "workly_otp",
        "recipients": [
            {
                "phone_number": "919876543210",
                "custom_params": [{"name": "otp", "value": "123456"}],
            }
        ],
    }
