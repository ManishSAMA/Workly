"""Opaque, signed cursors for keyset pagination (API §3.5).

A cursor encodes the sort key of the last item; it is signed so clients cannot forge it.
"""

import base64
import hashlib
import hmac
import json
from typing import Any

from app.core.config import settings
from app.core.errors import MalformedRequest

DEFAULT_LIMIT = 20
MAX_LIMIT = 50


def _sign(raw: bytes) -> str:
    key = settings.jwt_signing_key.get_secret_value().encode()
    return hmac.new(key, raw, hashlib.sha256).hexdigest()[:16]


def encode_cursor(values: dict[str, Any]) -> str:
    """Turn the last item's sort key into an opaque string."""
    raw = json.dumps(values, separators=(",", ":"), default=str).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=") + "." + _sign(raw)


def decode_cursor(cursor: str) -> dict[str, Any]:
    """Reverse encode_cursor. Raises MalformedRequest(CURSOR_INVALID) if tampered with."""
    try:
        body, sig = cursor.rsplit(".", 1)
        raw = base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))
        if not hmac.compare_digest(sig, _sign(raw)):
            raise ValueError
        return json.loads(raw)
    except ValueError as exc:
        raise MalformedRequest("CURSOR_INVALID", fields={"cursor": "INVALID"}) from exc
