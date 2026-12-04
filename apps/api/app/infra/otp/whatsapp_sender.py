"""WhatsAppOtpSender: delivers OTP codes through Meta's WhatsApp Cloud API.

Meta only allows business-initiated messages through an approved template. The configured
OTP template must contain one body variable ({{1}}) where this sender puts the code.
"""

import httpx
import structlog

from app.core.config import settings
from app.core.errors import DependencyUnavailable
from app.infra.otp.http_client import get_shared_client

log = structlog.get_logger("otp")


class WhatsAppOtpSender:
    def __init__(self, client: httpx.AsyncClient | None = None):
        self._injected_client = client

    async def send(self, phone_e164: str, code: str, locale: str) -> None:
        language = (
            settings.whatsapp_otp_template_language_hi if locale == "hi" else settings.whatsapp_otp_template_language
        )
        payload = {
            "messaging_product": "whatsapp",
            "to": phone_e164.removeprefix("+"),
            "type": "template",
            "template": {
                "name": settings.whatsapp_otp_template_name,
                "language": {"code": language},
                "components": [{"type": "body", "parameters": [{"type": "text", "text": code}]}],
            },
        }
        url = (
            f"{settings.whatsapp_api_base.rstrip('/')}/{settings.whatsapp_api_version}/"
            f"{settings.whatsapp_phone_number_id}/messages"
        )
        client = self._injected_client or get_shared_client(settings.whatsapp_timeout_seconds)
        try:
            response = await client.post(
                url,
                json=payload,
                headers={"Authorization": f"Bearer {settings.whatsapp_access_token.get_secret_value()}"},
            )
            response.raise_for_status()
        except httpx.HTTPError as exc:
            # Never log the code or the access token. The API returns 202 only after this succeeds.
            log.warning("otp_whatsapp_failed", error=type(exc).__name__, phone_suffix=phone_e164[-4:])
            raise DependencyUnavailable("DEPENDENCY_UNAVAILABLE", "WhatsApp OTP delivery failed") from exc
        log.info("otp_whatsapp_sent", phone_suffix=phone_e164[-4:], status=response.status_code)
