"""OTP delivery (SAD §18.3, ADR-021). get_otp_sender() picks the implementation from settings.

FastAPI itself generates, hashes and checks every code (identity/service.py); a sender only
delivers it:
    mock            -> writes the code to the API log (local development)
    android_gateway -> real SMS through an Android phone running "SMS Gateway for Android" (demo)
    whatsapp        -> Meta WhatsApp Cloud API template message
    wati            -> WATI WhatsApp template message
"""

from app.core.config import settings
from app.infra.otp.base import OtpSender
from app.infra.otp.mock_sender import MockOtpSender


def get_otp_sender() -> OtpSender:
    if settings.otp_provider == "mock":
        return MockOtpSender()
    if settings.otp_provider == "android_gateway":
        from app.infra.otp.android_gateway_sender import AndroidGatewayOtpSender

        return AndroidGatewayOtpSender()
    if settings.otp_provider == "whatsapp":
        from app.infra.otp.whatsapp_sender import WhatsAppOtpSender

        return WhatsAppOtpSender()
    if settings.otp_provider == "wati":
        from app.infra.otp.wati_sender import WatiOtpSender

        return WatiOtpSender()
    raise NotImplementedError(f"OTP provider {settings.otp_provider!r} is not implemented yet")


async def close_otp_senders() -> None:
    """Release provider resources during application shutdown."""
    from app.infra.otp.http_client import close_shared_client

    await close_shared_client()
