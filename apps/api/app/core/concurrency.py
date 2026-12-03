"""Optimistic concurrency (API §3.8, DB §4.2).

Editable rows carry a `version`. Clients send the version they last saw as
`expected_version`; a mismatch means someone else changed the row first.
"""

from app.core.errors import Conflict


def check_version(current: int, expected: int | None) -> None:
    """Raise 409 STALE_VERSION if the client edited an out-of-date copy."""
    if expected is not None and current != expected:
        raise Conflict("STALE_VERSION", fields={"current_version": current})
