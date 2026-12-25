"""Sends the 6-digit sign-in code over SMTP (any provider: SES, Brevo, Postmark, Gmail...).

Uses the standard library in a thread, so there is no extra dependency and the event loop never
waits on the mail server. Without SMTP_HOST the code goes to the log, which is how local
development signs in; production refuses instead, because a code in a log is not a delivery.
"""

import asyncio
import smtplib
import ssl
from email.message import EmailMessage

import structlog

from app.core.config import settings
from app.core.errors import DependencyUnavailable

log = structlog.get_logger("email")

_TEXT = {
    "en": (
        "{code} is your Workly sign-in code",
        "Your Workly sign-in code is {code}.\n\nIt works for {minutes} minutes. "
        "Nobody from Workly will ever ask you for it.\n\nIf you did not ask for this code, ignore this email.",
    ),
    "hi": (
        "{code} आपका Workly साइन-इन कोड है",
        "आपका Workly साइन-इन कोड {code} है।\n\nयह {minutes} मिनट तक काम करेगा। "
        "Workly का कोई व्यक्ति आपसे यह कोड कभी नहीं माँगेगा।\n\nअगर आपने यह कोड नहीं माँगा, तो इस ईमेल को अनदेखा करें।",
    ),
}


def build_message(address: str, code: str, locale: str) -> EmailMessage:
    """The email itself, in the user's language (plain text, so every mail client shows it)."""
    subject, body = _TEXT.get(locale, _TEXT["en"])
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = address
    message["Subject"] = subject.format(code=code)
    message.set_content(body.format(code=code, minutes=settings.otp_ttl_seconds // 60))
    return message


def _deliver(message: EmailMessage) -> None:
    """Blocking SMTP conversation. Always encrypted: TLS on port 465, STARTTLS on any other port."""
    context = ssl.create_default_context()
    timeout = settings.smtp_timeout_seconds
    if settings.smtp_port == 465:
        client: smtplib.SMTP = smtplib.SMTP_SSL(settings.smtp_host, 465, timeout=timeout, context=context)
    else:
        client = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout)
    with client:
        if settings.smtp_port != 465:
            client.starttls(context=context)
        if settings.smtp_user:
            client.login(settings.smtp_user, settings.smtp_password.get_secret_value())
        client.send_message(message)


async def send_sign_in_code(address: str, code: str, locale: str) -> None:
    """Email the code.

    Raises:
        DependencyUnavailable(EMAIL_UNAVAILABLE): the mail server failed, or production has none.
    """
    if not settings.smtp_host:
        if settings.is_production:
            raise DependencyUnavailable("EMAIL_UNAVAILABLE", "Email sign-in is not available. Use your phone number.")
        # A non-redacted key on purpose, so developers can sign in locally.
        log.info("mock_email_otp_sent", demo_code=code, email_domain=address.split("@")[-1])
        return
    try:
        await asyncio.to_thread(_deliver, build_message(address, code, locale))
    except (OSError, smtplib.SMTPException) as exc:
        log.warning("email_send_failed", error=type(exc).__name__)
        raise DependencyUnavailable("EMAIL_UNAVAILABLE", "We could not send the email. Please try again.") from exc
