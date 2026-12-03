"""AndroidGatewayOtpSender: sends the code as a real SMS through an Android phone that runs the
open-source "SMS Gateway for Android" app (github.com/capcom6/android-sms-gateway) in
Local Server mode. Dev and demo only; production refuses this provider (config.py).

The app's local API (https://docs.sms-gate.app/getting-started/local-server/):
    POST http://<phone-ip>:8080/message      HTTP Basic auth (user/password shown in the app)
    {"textMessage": {"text": "..."}, "phoneNumbers": ["+91..."]}
Reach the phone on the same Wi-Fi/hotspot, or over USB with `adb forward tcp:8080 tcp:8080`
and OTP_GATEWAY_URL=http://127.0.0.1:8080.

If the phone cannot be reached, the code is still written to the log (console fallback), so a
demo never gets stuck; the sign-in screen also shows it while OTP_MOCK_ECHO=true.
"""

import httpx
import structlog

from app.core.config import settings

log = structlog.get_logger("otp")

TEXT = {
    "en": "Your Workly code is {code}. It expires in 5 minutes. Do not share it.",
    "hi": "आपका Workly कोड {code} है। यह 5 मिनट में समाप्त होगा। इसे किसी को न बताएं।",
}


class AndroidGatewayOtpSender:
    async def send(self, phone_e164: str, code: str, locale: str) -> None:
        body = {"textMessage": {"text": TEXT.get(locale, TEXT["en"]).format(code=code)}, "phoneNumbers": [phone_e164]}
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.post(
                    settings.otp_gateway_url.rstrip("/") + "/message",
                    json=body,
                    auth=(settings.otp_gateway_user, settings.otp_gateway_password.get_secret_value()),
                )
                r.raise_for_status()
            log.info("otp_sms_queued", phone_suffix=phone_e164[-4:], status=r.status_code)
        except httpx.HTTPError as exc:
            # Console fallback: the code is not lost when the phone is offline (dev/demo only).
            log.warning("otp_gateway_failed", error=type(exc).__name__, demo_code=code, phone_suffix=phone_e164[-4:])
