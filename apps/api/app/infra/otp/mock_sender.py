"""MockOtpSender: writes the code to the log instead of sending an SMS (local/demo only)."""

import structlog

log = structlog.get_logger("otp")


class MockOtpSender:
    async def send(self, phone_e164: str, code: str, locale: str) -> None:
        # Uses a non-redacted key on purpose so developers can sign in locally.
        log.info("mock_otp_sent", demo_code=code, phone_suffix=phone_e164[-4:])
