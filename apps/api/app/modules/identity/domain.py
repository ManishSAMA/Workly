"""Pure business rules for identity: enums, transition tables, validation.
No I/O, no FastAPI, no SQLAlchemy — so these rules are fast to unit-test (SAD §25.11)."""

import re
from enum import StrEnum


class Capability(StrEnum):
    """Marketplace roles a user can hold; a user may hold both (DB §5.2)."""

    WORKER = "WORKER"  # can build a worker profile, apply, accept offers
    DEMAND = "DEMAND"  # can post jobs and hire


class UserStatus(StrEnum):
    ACTIVE = "ACTIVE"  # normal account
    SUSPENDED = "SUSPENDED"  # blocked by an admin, with a reason code
    DEACTIVATED = "DEACTIVATED"  # paused by the user
    PENDING_DELETION = "PENDING_DELETION"  # deletion requested; grace period running
    DELETED = "DELETED"  # anonymised; phone cleared


class AdminRole(StrEnum):
    SUPPORT = "SUPPORT"
    MODERATOR = "MODERATOR"
    VERIFICATION_REVIEWER = "VERIFICATION_REVIEWER"
    ANALYST = "ANALYST"
    TECH_ADMIN = "TECH_ADMIN"
    SUPER_ADMIN = "SUPER_ADMIN"


class OtpPurpose(StrEnum):
    SIGN_IN = "SIGN_IN"  # first factor: creates a session
    REAUTH = "REAUTH"  # step-up on an existing session: refreshes recent_auth_at (API §4.6)


class RevokedReason(StrEnum):
    """Why a session ended (auth_sessions.revoked_reason)."""

    SIGN_OUT = "SIGN_OUT"  # user signed out (this device or another one)
    ROTATION_REUSE = "ROTATION_REUSE"  # an old refresh secret was replayed: theft suspected
    ADMIN = "ADMIN"  # an admin revoked it
    ACCOUNT_SUSPENDED = "ACCOUNT_SUSPENDED"
    ACCOUNT_DELETED = "ACCOUNT_DELETED"
    REVOKE_ALL = "REVOKE_ALL"  # "sign out everywhere"
    EXPIRED = "EXPIRED"  # idle or absolute expiry reached


# Indian mobile numbers: 10 digits starting 6-9 (API §10.1 rule 1).
_MOBILE = re.compile(r"^[6-9]\d{9}$")
# Pragmatic email check: the sender will bounce the rest (mobile MVP email OTP).
_EMAIL = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")


def normalise_email(raw: str) -> str | None:
    """Lower-case and validate an email address. None when it cannot be an email."""
    email = raw.strip().lower()
    return email if len(email) <= 254 and bool(_EMAIL.match(email)) else None


def normalise_indian_mobile(raw: str) -> str | None:
    """Turn any common way of writing an Indian mobile number into E.164 (+91XXXXXXXXXX).

    Accepts "9876543210", "+91 98765 43210", "091-9876543210", "919876543210".
    Returns None when the result is not a valid Indian mobile number.
    """
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    elif len(digits) == 13 and digits.startswith("091"):
        digits = digits[3:]
    return f"+91{digits}" if _MOBILE.match(digits) else None


def capability_from_path(value: str) -> Capability | None:
    """Path segment `worker` / `demand` -> Capability (lower case in URLs, upper case in data)."""
    try:
        return Capability(value.upper())
    except ValueError:
        return None


# Letters (any script, so Devanagari works), spaces, dot, apostrophe, hyphen (API §10.6).
_NAME = re.compile(r"^[^\W\d_](?:[^\W\d_]|[ .'\-]|[\u0900-\u097F])*$")


def is_valid_display_name(name: str) -> bool:
    """2–60 characters of letters, spaces, `.`, `'` and `-` (Devanagari allowed)."""
    return 2 <= len(name) <= 60 and bool(_NAME.match(name))


def locale_from_accept_language(header: str | None) -> str:
    """Pick "hi" when the browser prefers Hindi over English, otherwise "en" (API §10.2 rule 4)."""
    if not header:
        return "en"
    for part in header.split(","):
        lang = part.split(";")[0].strip().lower()
        if lang.startswith("hi"):
            return "hi"
        if lang.startswith("en"):
            return "en"
    return "en"


def describe_user_agent(value: str | None) -> str | None:
    """Turn a User-Agent into a short label such as "Chrome on Android" for /me/sessions.

    Strings that do not look like a browser User-Agent (e.g. a device_label the client sent)
    are returned unchanged.
    """
    if not value or "Mozilla/" not in value:
        return value
    browser = next(
        (
            name
            for token, name in (
                ("Edg/", "Edge"),
                ("OPR/", "Opera"),
                ("SamsungBrowser", "Samsung Internet"),
                ("Firefox/", "Firefox"),
                ("Chrome/", "Chrome"),
                ("Safari/", "Safari"),
            )
            if token in value
        ),
        "Browser",
    )
    system = next(
        (
            name
            for token, name in (
                ("Android", "Android"),
                ("iPhone", "iPhone"),
                ("iPad", "iPad"),
                ("Windows", "Windows"),
                ("Mac OS X", "macOS"),
                ("Linux", "Linux"),
            )
            if token in value
        ),
        None,
    )
    return f"{browser} on {system}" if system else browser
