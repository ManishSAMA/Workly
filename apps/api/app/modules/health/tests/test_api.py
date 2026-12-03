"""HTTP tests for the health endpoints. They need no database: /live never touches one."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_live_returns_ok() -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/v1/health/live")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}
    assert res.headers["X-Correlation-ID"]
    assert res.headers["Cache-Control"] == "no-store"


def test_unknown_route_uses_error_envelope() -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/v1/does-not-exist")
    assert res.status_code == 404
    body = res.json()["error"]
    assert body["code"] == "NOT_FOUND"
    assert body["correlation_id"] == res.headers["X-Correlation-ID"]
