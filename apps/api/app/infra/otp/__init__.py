"""OTP delivery (SAD §18.3, ADR-021). get_otp_sender() picks the implementation from settings.

FastAPI itself generates, hashes and checks every code (identity/service.py); a sender only
delivers it:
    mock            -> writes the code to the API log (local development)
    android_gateway -> real SMS through an Android phone running "SMS Gateway for Android" (demo)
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
    raise NotImplementedError(f"OTP provider {settings.otp_provider!r} is not implemented yet")
