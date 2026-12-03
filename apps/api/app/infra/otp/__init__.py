"""OTP delivery (SAD §18.3, ADR-021). get_otp_sender() picks the implementation from settings."""

from app.core.config import settings
from app.infra.otp.base import OtpSender
from app.infra.otp.mock_sender import MockOtpSender


def get_otp_sender() -> OtpSender:
    """Only the mock sender exists in the MVP; production refuses to start with it (config.py)."""
    if settings.otp_provider == "mock":
        return MockOtpSender()
    raise NotImplementedError(f"OTP provider {settings.otp_provider!r} is not implemented yet")
