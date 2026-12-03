"""Error envelope (API §6): every error matches ErrorResponse; 500 hides the stack trace."""

from fastapi.testclient import TestClient

from app.core.errors import Conflict
from app.core.schemas import ErrorResponse
from app.main import create_app


def _app_with_test_routes():
    app = create_app()

    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("secret internal detail")

    @app.get("/conflict")
    async def conflict() -> None:
        raise Conflict("POSITION_ALREADY_FILLED")

    return app


def test_app_error_maps_to_envelope() -> None:
    with TestClient(_app_with_test_routes()) as client:
        res = client.get("/conflict")
    assert res.status_code == 409
    body = ErrorResponse.model_validate(res.json())
    assert body.error.code == "POSITION_ALREADY_FILLED"


def test_unexpected_error_hides_details() -> None:
    with TestClient(_app_with_test_routes(), raise_server_exceptions=False) as client:
        res = client.get("/boom")
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "INTERNAL_ERROR"
    assert "secret" not in res.text
