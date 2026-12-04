"""WatiOtpSender: delivers OTP codes through WATI's WhatsApp template API.

WATI business-initiated messages must use an approved template. The parameter name must match
the exact variable name configured in that template (for example `code` or `otp`).
"""

import httpx
import structlog

from app.core.config import settings
from app.core.errors import DependencyUnavailable
from app.infra.otp.http_client import get_shared_client

log = structlog.get_logger("otp")


class WatiOtpSender:
    def __init__(self, client: httpx.AsyncClient | None = None):
        self._injected_client = client

    async def send(self, phone_e164: str, code: str, locale: str) -> None:
        payload: dict[str, object] = {
            "template_name": settings.wati_otp_template_name,
            "broadcast_name": settings.wati_broadcast_name,
            "parameters": [{"name": settings.wati_otp_parameter_name, "value": code}],
        }
        if settings.wati_channel_number:
            payload["channel_number"] = settings.wati_channel_number

        client = self._injected_client or get_shared_client(settings.wati_timeout_seconds)
        try:
            response = await client.post(
                f"{settings.wati_base_url.rstrip('/')}/api/v1/sendTemplateMessage",
                params={"whatsappNumber": phone_e164.removeprefix("+")},
                json=payload,
                headers={"Authorization": f"Bearer {settings.wati_api_key.get_secret_value()}"},
            )
            response.raise_for_status()
        except httpx.HTTPError as exc:
            # Never log the code or the API key. The API returns 202 only after WATI accepts the send.
            log.warning("otp_wati_failed", error=type(exc).__name__, phone_suffix=phone_e164[-4:])
            raise DependencyUnavailable("DEPENDENCY_UNAVAILABLE", "WATI OTP delivery failed") from exc
        log.info("otp_wati_sent", phone_suffix=phone_e164[-4:], status=response.status_code)
