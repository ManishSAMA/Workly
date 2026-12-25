"""Outgoing email. One message type for now: the sign-in code (identity module)."""

from app.infra.email.smtp_sender import send_sign_in_code

__all__ = ["send_sign_in_code"]
