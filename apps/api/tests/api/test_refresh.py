"""Refresh rotation, reuse detection, sign-out and sessions (API §4.4, §4.5, §10.3, §10.8, §10.9)."""

import uuid
from datetime import timedelta

from fastapi.testclient import TestClient

from app.modules.identity.tokens import REFRESH_COOKIE
from tests.api.auth_helpers import bearer, csrf, run_sql, sign_in
from tests.conftest import random_phone, requires_db

pytestmark = requires_db


def _age_rotation(session_id: str, by: timedelta) -> None:
    """Pretend the last rotation happened `by` ago (to step past the 10 s grace)."""
    run_sql(
        "UPDATE auth_sessions SET rotated_at = rotated_at - make_interval(secs => :secs) WHERE id = :id",
        {"secs": by.total_seconds(), "id": uuid.UUID(session_id)},
    )


def test_refresh_rotates_the_cookie(api: TestClient) -> None:
    sign_in(api, random_phone())
    before = api.cookies.get(REFRESH_COOKIE)
    res = api.post("/api/v1/auth/refresh", headers=csrf(api))
    assert res.status_code == 200, res.text
    assert res.json()["user"]["is_new"] is False
    assert api.cookies.get(REFRESH_COOKIE) != before


def test_refresh_needs_csrf_header(api: TestClient) -> None:
    sign_in(api, random_phone())
    res = api.post("/api/v1/auth/refresh")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "CSRF_FAILED"


def test_old_cookie_within_grace_still_works(api: TestClient) -> None:
    sign_in(api, random_phone())
    old = api.cookies.get(REFRESH_COOKIE)
    assert api.post("/api/v1/auth/refresh", headers=csrf(api)).status_code == 200
    # A second tab sends the old secret right away: token, no new cookie.
    res = api.post("/api/v1/auth/refresh", headers=csrf(api), cookies={REFRESH_COOKIE: old})
    assert res.status_code == 200
    assert "workly_rt" not in res.headers.get("set-cookie", "")


def test_old_cookie_after_grace_revokes_session(api: TestClient) -> None:
    sign_in(api, random_phone())
    old = api.cookies.get(REFRESH_COOKIE) or ""
    assert api.post("/api/v1/auth/refresh", headers=csrf(api)).status_code == 200
    current = api.cookies.get(REFRESH_COOKIE)
    headers = csrf(api)  # the failed refresh below clears the cookie jar
    _age_rotation(old.split(".")[0], timedelta(seconds=30))

    stolen = api.post(
        "/api/v1/auth/refresh",
        headers=headers,
        cookies={REFRESH_COOKIE: old} | {"workly_csrf": headers["X-CSRF-Token"]},
    )
    assert stolen.status_code == 401
    assert stolen.json()["error"]["code"] == "SESSION_REVOKED"
    # The whole session is dead, including for the legitimate holder of the newest cookie.
    legit = api.post(
        "/api/v1/auth/refresh",
        headers=headers,
        cookies={REFRESH_COOKIE: current or "", "workly_csrf": headers["X-CSRF-Token"]},
    )
    assert legit.json()["error"]["code"] == "SESSION_REVOKED"


def test_sign_out_revokes_and_clears(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    res = api.post("/api/v1/auth/sign-out", headers=csrf(api))
    assert res.status_code == 204
    assert api.cookies.get(REFRESH_COOKIE) is None
    # The access token is still signed, but identity routes check the session.
    assert api.get("/api/v1/me", headers=bearer(token)).json()["error"]["code"] == "SESSION_REVOKED"


def test_refresh_without_cookie_is_session_expired(api: TestClient) -> None:
    api.cookies.set("workly_csrf", "abc")
    res = api.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": "abc"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "SESSION_EXPIRED"


def test_list_and_revoke_other_session(api: TestClient) -> None:
    phone = random_phone()
    first = sign_in(api, phone, **{"User-Agent": "Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile"})
    second = sign_in(api, phone)
    sessions = api.get("/api/v1/me/sessions", headers=bearer(second["access_token"])).json()["items"]
    assert len(sessions) == 2
    current = [s for s in sessions if s["is_current"]]
    other = [s for s in sessions if not s["is_current"]][0]
    assert len(current) == 1
    assert other["device_label"] == "Chrome on Android"

    res = api.delete(f"/api/v1/me/sessions/{other['id']}", headers=bearer(second["access_token"]))
    assert res.status_code == 204
    assert api.get("/api/v1/me", headers=bearer(first["access_token"])).status_code == 401
    again = api.delete(f"/api/v1/me/sessions/{other['id']}", headers=bearer(second["access_token"]))
    assert again.json()["error"]["code"] == "SESSION_NOT_FOUND"
