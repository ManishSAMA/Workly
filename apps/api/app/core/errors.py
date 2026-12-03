"""Application error hierarchy and the handlers that turn errors into the error envelope.

SAD §11.15, API §6. Every non-2xx response has the body:

    {"error": {"code": "...", "message": "...", "fields": {...}, "correlation_id": "..."}}

Raise an existing class with a new code string for a new error code, e.g.
    raise Conflict("POSITION_ALREADY_FILLED")
Unexpected exceptions become 500 INTERNAL_ERROR; the stack trace goes to logs only.
"""

from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = structlog.get_logger(__name__)


class AppError(Exception):
    """Base for expected, client-visible errors. Mapped to the error envelope."""

    status: int = 400

    def __init__(
        self,
        code: str,
        message: str | None = None,
        fields: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ):
        super().__init__(message or code)
        self.code = code
        self.message = message or code.replace("_", " ").capitalize()
        self.fields = fields or {}
        self.headers = headers or {}  # e.g. Retry-After on 429


class MalformedRequest(AppError):
    status = 400


class AuthRequired(AppError):
    status = 401


class Forbidden(AppError):
    status = 403


class NotFound(AppError):
    status = 404


class Conflict(AppError):
    status = 409


class PayloadTooLarge(AppError):
    status = 413


class ValidationFailed(AppError):
    status = 422


class RateLimited(AppError):
    status = 429


class DependencyUnavailable(AppError):
    status = 503


def _correlation_id(request: Request) -> str:
    return getattr(request.state, "correlation_id", "") or ""


def error_body(code: str, message: str, correlation_id: str, fields: dict[str, Any] | None = None) -> dict:
    """Build the error envelope (API §6.1)."""
    return {"error": {"code": code, "message": message, "fields": fields or {}, "correlation_id": correlation_id}}


# HTTP status -> default code, for errors raised by FastAPI/Starlette itself (e.g. unknown route).
_STATUS_CODES = {
    400: "MALFORMED_REQUEST",
    401: "AUTH_REQUIRED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    413: "PAYLOAD_TOO_LARGE",
    429: "RATE_LIMITED",
}


def install_exception_handlers(app: FastAPI) -> None:
    """Register every handler on the app. Called once from create_app()."""

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            error_body(exc.code, exc.message, _correlation_id(request), exc.fields),
            status_code=exc.status,
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Map Pydantic errors to "field.path" -> FIELD_CODE (API §6.2, §6.5).
        fields: dict[str, str] = {}
        for err in exc.errors():
            loc = [str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")]
            path = ".".join(loc) or "_"
            fields[path] = str(err.get("type", "INVALID")).upper()
        return JSONResponse(
            error_body("VALIDATION_FAILED", "Some fields are not valid.", _correlation_id(request), fields),
            status_code=422,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _STATUS_CODES.get(exc.status_code, "HTTP_ERROR")
        return JSONResponse(error_body(code, str(exc.detail), _correlation_id(request)), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
        # Never leak internals: log the stack trace, return only the correlation ID.
        log.exception("unhandled_error", path=request.url.path)
        return JSONResponse(
            error_body("INTERNAL_ERROR", "Something went wrong.", _correlation_id(request)), status_code=500
        )
