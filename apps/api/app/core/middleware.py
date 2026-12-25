"""HTTP middleware, installed in the order fixed by SAD §11.12 / API §29.4.

Request pipeline (outermost first):
    1. Body-size limit       -> 413 before any parsing (1 MB JSON, 6 MB multipart uploads)
    2. Correlation ID        -> must exist before anything logs; echoed in X-Correlation-ID
    3. Security headers      -> Cache-Control: no-store, X-Content-Type-Options: nosniff
    4. Request logging       -> method, route template, status, latency
    5. Gzip                  -> compress responses of 1 KB or more
    6. Exception mapping     -> app/core/errors.py (registered as exception handlers)
   7+. Route dependencies    -> rate limit, auth, capability, validation, idempotency, use case

Starlette runs the LAST added middleware FIRST, so install_middleware() adds them in reverse.
These are plain ASGI-style classes (not BaseHTTPMiddleware) to keep streaming bodies working.
"""

import json
import re
import time
import uuid

import structlog
from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import error_body

log = structlog.get_logger("http")

JSON_LIMIT_BYTES = 1 * 1024 * 1024
MULTIPART_LIMIT_BYTES = 6 * 1024 * 1024
_VALID_CID = re.compile(r"^[0-9A-Za-z-]{10,64}$")  # ULID or UUID shapes


async def _send_json(send: Send, status: int, body: bytes) -> None:
    await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"application/json")]})
    await send({"type": "http.response.body", "body": body})


class _BodyTooLarge(BaseException):
    """Stops a request whose body passed the limit. Not an Exception, so no handler below turns it into a 500."""


class BodySizeLimitMiddleware:
    """(1) Reject bodies over the limit with 413 PAYLOAD_TOO_LARGE before parsing."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = dict(scope["headers"])
        is_multipart = headers.get(b"content-type", b"").startswith(b"multipart/")
        limit = MULTIPART_LIMIT_BYTES if is_multipart else JSON_LIMIT_BYTES
        too_large = json.dumps(error_body("PAYLOAD_TOO_LARGE", "Request body is too large.", "")).encode()
        length = headers.get(b"content-length", b"")
        if length.isdigit() and int(length) > limit:
            await _send_json(send, 413, too_large)
            return

        # A chunked request declares no length, so count what really arrives as well.
        received = 0
        started = False

        async def counted_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise _BodyTooLarge
            return message

        async def tracked_send(message: Message) -> None:
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, counted_receive, tracked_send)
        except _BodyTooLarge:
            if not started:
                await _send_json(send, 413, too_large)


class CorrelationIdMiddleware:
    """(2) Accept a valid incoming X-Correlation-ID (from Caddy) or create one; bind it to logs."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming = dict(scope["headers"]).get(b"x-correlation-id", b"").decode()
        cid = incoming if _VALID_CID.match(incoming) else str(uuid.uuid4())
        scope.setdefault("state", {})["correlation_id"] = cid
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(correlation_id=cid)

        async def send_with_header(message: Message) -> None:
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)["X-Correlation-ID"] = cid
            await send(message)

        await self.app(scope, receive, send_with_header)


class SecurityHeadersMiddleware:
    """(3) API responses are never cached by browsers or proxies, and never MIME-sniffed."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers.setdefault("Cache-Control", "no-store")
                headers["X-Content-Type-Options"] = "nosniff"
            await send(message)

        await self.app(scope, receive, send_with_headers)


class RequestLoggingMiddleware:
    """(4) One log line per request: method, route template (not raw path), status, latency.

    The per-minute api_request_stats counter (analytics.record_request_stat) hooks in here
    once the analytics module is implemented; it is loss-tolerant by design.
    """

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = time.perf_counter()
        status = 500

        async def capture_status(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, capture_status)
        finally:
            route = scope.get("route")
            log.info(
                "request",
                method=scope["method"],
                route=getattr(route, "path", scope["path"]),
                status=status,
                latency_ms=round((time.perf_counter() - started) * 1000, 1),
            )


def install_middleware(app: FastAPI) -> None:
    """Add middleware so that it RUNS in the SAD §11.12 order (added in reverse)."""
    app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)  # runs 5th
    app.add_middleware(RequestLoggingMiddleware)  # runs 4th
    app.add_middleware(SecurityHeadersMiddleware)  # runs 3rd
    app.add_middleware(CorrelationIdMiddleware)  # runs 2nd
    app.add_middleware(BodySizeLimitMiddleware)  # runs 1st
