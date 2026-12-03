"""structlog configuration with PII redaction (SAD §24.9).

Logs are JSON lines in staging/production and readable console lines locally.
Keys that may carry personal data are masked before anything is written.
"""

import logging

import structlog

# Keys whose values must never reach the logs.
_REDACT_KEYS = {
    "phone",
    "phone_e164",
    "otp",
    "code",
    "token",
    "access_token",
    "refresh_token",
    "password",
    "authorization",
    "address_line",
    "lat",
    "lng",
}


def _redact(_logger: object, _name: str, event: dict) -> dict:
    for key in list(event):
        if key.lower() in _REDACT_KEYS:
            event[key] = "***"
    return event


def configure_logging(level: str = "INFO", json_logs: bool = False) -> None:
    """Configure structlog once at process start."""
    logging.basicConfig(format="%(message)s", level=level)
    renderer = structlog.processors.JSONRenderer() if json_logs else structlog.dev.ConsoleRenderer()
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,  # adds correlation_id bound by middleware
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            _redact,
            structlog.processors.format_exc_info,
            renderer,
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.getLevelName(level)),
    )
