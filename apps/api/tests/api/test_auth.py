"""OTP sign-in, /me and capabilities against the real database (API §10.1, §10.2, §10.5–§10.7)."""

import uuid

from fastapi.testclient import TestClient

from app.modules.identity.tokens import CSRF_COOKIE, REFRESH_COOKIE
from tests.api.auth_helpers import bearer, request_code, sign_in
from tests.conftest import random_phone, requires_db

pytestmark = requires_db


def test_first_sign_in_creates_account_and_sets_cookies(api: TestClient) -> None:
    phone = random_phone()
    body = sign_in(api, phone, **{"Accept-Language": "hi-IN,hi;q=0.9"})

    assert body["token_type"] == "Bearer"
    assert body["expires_in"] == 900
    user = body["user"]
    assert user["is_new"] is True
    assert user["locale"] == "hi"
    assert user["capabilities"] == []
    assert user["pending_consents"] == ["TERMS_PRIVACY"]
    assert api.cookies.get(REFRESH_COOKIE) and api.cookies.get(CSRF_COOKIE)

    me = api.get("/api/v1/me", headers=bearer(body["access_token"])).json()
    assert me["phone_e164"] == phone
    assert me["version"] == 1


def test_second_sign_in_is_not_new(api: TestClient) -> None:
    phone = random_phone()
    first = sign_in(api, phone)
    second = sign_in(api, phone)
    assert second["user"]["is_new"] is False
    assert second["user"]["id"] == first["user"]["id"]


def test_phone_formats_are_normalised(api: TestClient) -> None:
    digits = random_phone()[3:]
    sign_in(api, f"+91{digits}")
    again = sign_in(api, f"0{digits[:5]} {digits[5:]}")
    assert again["user"]["is_new"] is False


def test_invalid_phone_is_rejected(api: TestClient) -> None:
    res = api.post("/api/v1/auth/otp/request", json={"phone": "+911234567890"})
    assert res.status_code == 422
    assert res.json()["error"]["fields"] == {"phone": "INVALID_FORMAT"}


def test_wrong_code_counts_and_burns_the_challenge(api: TestClient) -> None:
    phone = random_phone()
    challenge = request_code(api, phone)
    wrong = "000000" if challenge["dev_code"] != "000000" else "111111"
    payload = {"challenge_id": challenge["challenge_id"], "code": wrong, "phone": phone}
    for _ in range(5):
        res = api.post("/api/v1/auth/otp/verify", json=payload)
        assert res.status_code == 401
        assert res.json()["error"]["code"] == "OTP_INVALID"
    # Five attempts used: even the right code no longer works (API §10.2 rule 1).
    payload["code"] = challenge["dev_code"]
    assert api.post("/api/v1/auth/otp/verify", json=payload).status_code == 401


def test_code_cannot_be_used_twice(api: TestClient) -> None:
    phone = random_phone()
    challenge = request_code(api, phone)
    payload = {"challenge_id": challenge["challenge_id"], "code": challenge["dev_code"], "phone": phone}
    assert api.post("/api/v1/auth/otp/verify", json=payload).status_code == 200
    assert api.post("/api/v1/auth/otp/verify", json=payload).status_code == 401


def test_code_is_bound_to_its_phone(api: TestClient) -> None:
    phone = random_phone()
    challenge = request_code(api, phone)
    payload = {"challenge_id": challenge["challenge_id"], "code": challenge["dev_code"], "phone": random_phone()}
    assert api.post("/api/v1/auth/otp/verify", json=payload).json()["error"]["code"] == "OTP_INVALID"


def test_unknown_challenge_is_otp_invalid(api: TestClient) -> None:
    payload = {"challenge_id": str(uuid.uuid4()), "code": "123456", "phone": random_phone()}
    assert api.post("/api/v1/auth/otp/verify", json=payload).json()["error"]["code"] == "OTP_INVALID"


def test_resend_cooldown(api: TestClient) -> None:
    phone = random_phone()
    request_code(api, phone)
    res = api.post("/api/v1/auth/otp/request", json={"phone": phone})
    assert res.status_code == 429
    assert res.json()["error"]["fields"] == {"limiter": "otp_resend"}
    assert int(res.headers["Retry-After"]) <= 30


def test_patch_me_with_version_check(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    res = api.patch("/api/v1/me", json={"expected_version": 1, "display_name": "रमेश कुमार"}, headers=bearer(token))
    assert res.status_code == 200, res.text
    assert res.json()["display_name"] == "रमेश कुमार"
    assert res.json()["version"] == 2

    stale = api.patch("/api/v1/me", json={"expected_version": 1, "locale": "en"}, headers=bearer(token))
    assert stale.status_code == 409
    assert stale.json()["error"] == stale.json()["error"] | {"code": "STALE_VERSION", "fields": {"current_version": 2}}

    bad = api.patch("/api/v1/me", json={"expected_version": 2, "display_name": "R2D2"}, headers=bearer(token))
    assert bad.status_code == 422


def test_add_capability_needs_a_name(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    res = api.post("/api/v1/me/capabilities/worker", headers=bearer(token) | {"Idempotency-Key": "cap-worker-1"})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "PROFILE_INCOMPLETE"


def test_add_demand_capability_is_idempotent(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    headers = bearer(token) | {"Idempotency-Key": f"cap-{uuid.uuid4().hex[:12]}"}
    body = {"demand_display_name": "Sharma Household", "account_kind": "HOUSEHOLD"}

    first = api.post("/api/v1/me/capabilities/demand", json=body, headers=headers)
    assert first.status_code == 201, first.text
    assert first.json()["me"]["capabilities"] == ["DEMAND"]
    assert first.json()["me"]["has_demand_profile"] is True

    replay = api.post("/api/v1/me/capabilities/demand", json=body, headers=headers)
    assert replay.status_code == 201  # same key + same body: the stored answer

    reused = api.post("/api/v1/me/capabilities/demand", json=body | {"account_kind": "EMPLOYER"}, headers=headers)
    assert reused.status_code == 409
    assert reused.json()["error"]["code"] == "IDEMPOTENCY_KEY_REUSED"

    other_key = bearer(token) | {"Idempotency-Key": f"cap-{uuid.uuid4().hex[:12]}"}
    again = api.post("/api/v1/me/capabilities/demand", json=body, headers=other_key)
    assert again.status_code == 200  # already held


def test_capability_requires_idempotency_key(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    res = api.post("/api/v1/me/capabilities/worker", headers=bearer(token))
    assert res.json()["error"]["code"] == "IDEMPOTENCY_KEY_REQUIRED"


def test_unknown_capability_is_404(api: TestClient) -> None:
    token = sign_in(api, random_phone())["access_token"]
    res = api.post("/api/v1/me/capabilities/admin", headers=bearer(token) | {"Idempotency-Key": "cap-admin-1"})
    assert res.status_code == 404
