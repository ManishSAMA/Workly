"""Backend deltas for the two-app Android MVP, tested end-to-end against the real database.

Covered:
1. Email OTP sign-in (+ dev_code echo) and mobile JSON refresh/sign-out (X-Client-Type: mobile).
2. The 5 job posts / day limit (429 DAILY_JOB_LIMIT_REACHED) on create and repost.
3. The start handshake: wrong code 422 INVALID_START_CODE; QR token and 6-digit code both start.
4. Worker completion (after photo + payment confirmation) -> client verify -> mutual review.
5. WebSocket broadcasts: job.created, assignment.confirmed (with secrets client-only),
   assignment.started.
"""

import io
import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import settings
from tests.api.auth_helpers import bearer, sign_in
from tests.conftest import random_phone, requires_db

pytestmark = requires_db
V1 = "/api/v1"
_created: list[dict] = []  # auth headers of workers made by a test; paused afterwards


@pytest.fixture(autouse=True)
def pause_test_workers(api: TestClient) -> Any:
    """Hide this test's workers again, so leftovers never outrank the next run's workers."""
    yield
    while _created:
        api.post(f"{V1}/worker/profile/pause", headers=_created.pop())


@pytest.fixture
def local_media(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "media_store", "local")


def _token_with(api: TestClient, cap: str, name: str) -> tuple[dict, uuid.UUID]:
    """Sign a new user in, name them, add `cap`; return auth headers and the user id."""
    body = sign_in(api, random_phone())
    h = bearer(body["access_token"])
    assert api.patch(f"{V1}/me", json={"expected_version": 1, "display_name": name}, headers=h).status_code == 200
    extra = {"demand_display_name": name} if cap == "demand" else None
    res = api.post(f"{V1}/me/capabilities/{cap}", json=extra, headers=h | {"Idempotency-Key": uuid.uuid4().hex})
    assert res.status_code == 201, res.text
    return bearer(res.json()["access_token"]), uuid.UUID(body["user"]["id"])


def _locality(api: TestClient, h: dict) -> dict:
    items = api.get(f"{V1}/catalog/localities", params={"q": "Sector 14"}, headers=h).json()["items"]
    assert items, "run `python -m seeds catalog` first"
    return items[0]


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (40, 30), "orange").save(buf, "PNG")
    return buf.getvalue()


def _upload(api: TestClient, h: dict, kind: str = "JOB_PHOTO") -> str:
    res = api.post(
        f"{V1}/media/upload-direct", data={"kind": kind}, files={"file": ("p.png", _png(), "image/png")}, headers=h
    )
    assert res.status_code == 201, res.text
    return res.json()["media_id"]


def _worker(api: TestClient, name: str, loc: dict) -> tuple[dict, uuid.UUID, dict]:
    """A published, available-now plumber ~100 m from the locality. Returns (headers, user_id, raw_signin)."""
    raw = sign_in(api, random_phone())
    h = bearer(raw["access_token"])
    assert api.patch(f"{V1}/me", json={"expected_version": 1, "display_name": name}, headers=h).status_code == 200
    res = api.post(f"{V1}/me/capabilities/worker", headers=h | {"Idempotency-Key": uuid.uuid4().hex})
    assert res.status_code == 201, res.text
    h = bearer(res.json()["access_token"])
    profile = {
        "display_name": name,
        "locality_id": loc["id"],
        "lat": loc["lat"] + 0.0009,
        "lng": loc["lng"],
        "service_radius_km": 10,
        "skills": ["pipe_repair", "leak_fixing"],
        "trades": [
            {"trade_code": "plumber", "is_primary": True, "experience_years": 15, "expected_daily_paise": 70000}
        ],
    }
    assert api.put(f"{V1}/worker/profile", json=profile, headers=h).status_code == 200
    assert api.post(f"{V1}/worker/profile/publish", headers=h).json()["publication_state"] == "PUBLISHED"
    assert api.put(f"{V1}/worker/availability", json={"available_now": True}, headers=h).json()["available_now"]
    _created.append(h)
    return h, uuid.UUID(raw["user"]["id"]), raw


def _job(api: TestClient, h: dict, loc: dict, *, photo: str | None = None, publish: bool = True) -> dict:
    body: dict[str, Any] = {
        "demand_type": "INSTANT",
        "title": "Kitchen tap leaking",
        "description": "Drips all night",
        "locality_id": loc["id"],
        "arrive_within_min": 60,
        "address_line": "House 12, Lane 3",
        "issue_category": "tap_repair",
        "checklist": ["small_issue", "single_pipe"],
        "positions": [{"trade_code": "plumber", "required_skills": ["pipe_repair"], "pay_paise": 80000}],
    }
    if photo:
        body["before_photo_media_id"] = photo
    res = api.post(f"{V1}/jobs", json=body, headers=h)
    assert res.status_code == 201, res.text
    job = res.json()
    if publish:
        published = api.post(f"{V1}/jobs/{job['id']}/publish", headers=h)
        assert published.status_code == 200, published.text
        job = published.json()
    return job


# ---------------------------------------------------------------- 1. email OTP + mobile refresh


def test_email_otp_and_mobile_refresh(api: TestClient) -> None:
    email = f"manu{uuid.uuid4().hex[:10]}@example.com"
    res = api.post(f"{V1}/auth/otp/request", json={"identifier": email, "channel": "EMAIL"})
    assert res.status_code == 202, res.text
    challenge = res.json()
    assert challenge["dev_code"]  # echoed in mock mode: zero SMTP needed

    res = api.post(
        f"{V1}/auth/otp/verify",
        json={"challenge_id": challenge["challenge_id"], "code": challenge["dev_code"], "email": email.upper()},
        headers={"X-Client-Type": "mobile"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["refresh_token"], "mobile clients get the refresh token in the JSON body"
    h = bearer(body["access_token"])
    me = api.get(f"{V1}/me", headers=h).json()
    assert me["email"] == email and me["phone_e164"] == ""

    # Mobile refresh: JSON body token, no cookies, no CSRF.
    res = api.post(f"{V1}/auth/refresh", json={"refresh_token": body["refresh_token"]})
    assert res.status_code == 200, res.text
    rotated = res.json()
    assert rotated["refresh_token"] and rotated["refresh_token"] != body["refresh_token"]

    # Mobile sign-out with the body token, then the token is dead.
    assert api.post(f"{V1}/auth/sign-out", json={"refresh_token": rotated["refresh_token"]}).status_code == 204
    res = api.post(f"{V1}/auth/refresh", json={"refresh_token": rotated["refresh_token"]})
    assert res.status_code == 401

    # Backward compatibility: a bare identifier still means "phone".
    res = api.post(f"{V1}/auth/otp/request", json={"identifier": random_phone()})
    assert res.status_code == 202 and res.json()["dev_code"]


# ---------------------------------------------------------------- 2. daily limit


def test_daily_job_post_limit(api: TestClient) -> None:
    hirer, _ = _token_with(api, "demand", "Limit Tester")
    loc = _locality(api, hirer)
    jobs = [_job(api, hirer, loc, publish=False) for _ in range(5)]
    sixth = api.post(
        f"{V1}/jobs",
        json={
            "demand_type": "INSTANT",
            "title": "Sixth job today",
            "locality_id": loc["id"],
            "arrive_within_min": 60,
            "positions": [{"trade_code": "plumber", "pay_paise": 50000}],
        },
        headers=hirer,
    )
    assert sixth.status_code == 429, sixth.text
    assert sixth.json()["error"]["code"] == "DAILY_JOB_LIMIT_REACHED"

    # The drafts created today were already counted: publishing them is still fine.
    published = api.post(f"{V1}/jobs/{jobs[0]['id']}/publish", headers=hirer)
    assert published.status_code == 200, published.text

    # Reposting is also subject to the limit.
    api.post(f"{V1}/jobs/{jobs[0]['id']}/cancel", json={"reason": "JOB_NO_LONGER_NEEDED"}, headers=hirer)
    repost = api.post(f"{V1}/jobs/{jobs[0]['id']}/repost", headers=hirer)
    assert repost.status_code == 429 and repost.json()["error"]["code"] == "DAILY_JOB_LIMIT_REACHED"


# ---------------------------------------------------------------- 3+4. handshake + completion flow


def test_handshake_and_completion_flow(api: TestClient, local_media: None) -> None:
    hirer, _ = _token_with(api, "demand", "Handshake Hirer")
    loc = _locality(api, hirer)
    worker, _, _ = _worker(api, "Handshake Worker", loc)
    before_photo = _upload(api, hirer)

    job = _job(api, hirer, loc, photo=before_photo)
    assert job["issue_category"] == "tap_repair" and job["checklist"] == ["small_issue", "single_pipe"]
    assert job["before_photo_url"]

    # The dynamic form is seeded.
    forms = api.get(f"{V1}/catalog/service-forms", headers=worker).json()["items"]
    plumber_form = next(f for f in forms if f["trade_code"] == "plumber")
    assert {c["code"] for c in plumber_form["issue_categories"]} >= {"pipe_leakage", "tap_repair"}
    assert {c["code"] for c in plumber_form["checklist_options"]} >= {"small_issue"}

    # On-duty feed: trade + geo filtered, with the display fields the worker app needs.
    feed = api.get(f"{V1}/jobs", params={"feed": "nearby"}, headers=worker).json()["items"]
    item = next(i for i in feed if i["job_id"] == job["id"])
    assert item["issue_category"] == "tap_repair" and item["checklist"] == ["small_issue", "single_pipe"]
    assert item["before_photo_url"] and item["distance_km"] is not None
    assert item["description"] == "Drips all night" and item["expires_at"]
    assert item["client_name"] == "Handshake" and item["client_rating"] is not None  # first name only

    # Claim: direct accept creates a CONFIRMED assignment.
    claimed = api.post(f"{V1}/jobs/{job['id']}/accept", headers=worker)
    assert claimed.status_code == 201, claimed.text
    aid = claimed.json()["assignment_id"]

    # The client projection carries the start handshake; the worker's never does.
    client_view = api.get(f"{V1}/assignments/{aid}", headers=hirer).json()
    assert client_view["status"] == "CONFIRMED"
    code: str = client_view["start_code"]
    assert len(code) == 6 and code.isdigit() and client_view["qr_token"]
    assert client_view["worker_trade_label"] == "Plumber" and client_view["worker_experience_years"] == 15
    assert client_view["worker_rating"] is not None and client_view["contact_phone"]
    assert client_view["worker_distance_km"] is not None and client_view["worker_distance_km"] < 1
    worker_view = api.get(f"{V1}/assignments/{aid}", headers=worker).json()
    assert "start_code" not in worker_view and "qr_token" not in worker_view
    assert "worker_rating" not in worker_view
    assert (
        worker_view["checklist"] == ["small_issue", "single_pipe"] and worker_view["description"] == "Drips all night"
    )
    assert worker_view["site_lat"] is not None and worker_view["before_photo_url"]
    assert "site_lat" not in client_view  # the client knows their own address

    # Wrong code: 422 INVALID_START_CODE.
    wrong = f"{(int(code) + 1) % 1_000_000:06d}"
    bad = api.post(f"{V1}/assignments/{aid}/start", json={"start_code": wrong}, headers=worker)
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "INVALID_START_CODE"

    # Right code starts the job.
    ok = api.post(f"{V1}/assignments/{aid}/start", json={"start_code": code}, headers=worker)
    assert ok.status_code == 200 and ok.json()["status"] == "IN_PROGRESS"

    # Worker completion requires the payment confirmation, then the after photo + note.
    after_photo = _upload(api, worker)
    refused = api.post(
        f"{V1}/assignments/{aid}/completion",
        json={"after_photo_media_id": after_photo, "completion_note": "Fixed", "payment_received_confirmed": False},
        headers=worker,
    )
    assert refused.status_code == 422 and refused.json()["error"]["code"] == "PAYMENT_CONFIRMATION_REQUIRED"
    submitted = api.post(
        f"{V1}/assignments/{aid}/completion",
        json={
            "after_photo_media_id": after_photo,
            "completion_note": "New washer fitted",
            "payment_received_confirmed": True,
        },
        headers=worker,
    )
    assert submitted.status_code == 200 and submitted.json()["status"] == "COMPLETION_PENDING"
    pending = api.get(f"{V1}/assignments/{aid}", headers=hirer).json()
    assert pending["completion_note"] == "New washer fitted" and pending["after_photo_url"]
    assert pending["contact_phone"]  # the client still pays the worker at this step
    assert "completion_note" not in api.get(f"{V1}/assignments/{aid}", headers=worker).json()

    # Only the client verifies.
    assert api.post(f"{V1}/assignments/{aid}/completion", headers=worker).status_code == 403
    verified = api.post(f"{V1}/assignments/{aid}/completion", headers=hirer)
    assert verified.status_code == 200 and verified.json()["status"] == "COMPLETED"

    # Mutual review rights opened by the verification. Sub-scores are optional and per direction.
    wrong_dim = {"overall_score": 5, "scores": {"paid_on_time": 5}}
    assert api.put(f"{V1}/assignments/{aid}/review", json=wrong_dim, headers=hirer).status_code == 422
    scored = {"overall_score": 5, "scores": {"quality": 5, "punctuality": 4, "behaviour": 5}}
    review = api.put(f"{V1}/assignments/{aid}/review", json=scored, headers=hirer)
    assert review.status_code == 201 and review.json()["scores"]["punctuality"] == 4
    safety = {"overall_score": 4, "scores": {"behaviour": 5, "fair_treatment": 4, "workplace_safety": 5}}
    assert api.put(f"{V1}/assignments/{aid}/review", json=safety, headers=worker).status_code == 201


# ---------------------------------------------------------------- 5. websocket broadcasts


def test_websocket_broadcasts(api: TestClient, local_media: None) -> None:
    hirer_raw = sign_in(api, random_phone())
    h = bearer(hirer_raw["access_token"])
    assert api.patch(f"{V1}/me", json={"expected_version": 1, "display_name": "WS Hirer"}, headers=h).status_code == 200
    res = api.post(
        f"{V1}/me/capabilities/demand",
        json={"demand_display_name": "WS Hirer"},
        headers=h | {"Idempotency-Key": uuid.uuid4().hex},
    )
    assert res.status_code == 201, res.text
    hirer = bearer(res.json()["access_token"])
    loc = _locality(api, hirer)
    worker, _, worker_raw = _worker(api, "WS Worker", loc)

    with (
        api.websocket_connect(f"{V1}/ws?token={worker_raw['access_token']}") as ws_worker,
        api.websocket_connect(f"{V1}/ws?token={hirer_raw['access_token']}") as ws_client,
    ):
        ws_worker.send_json({"type": "duty", "on_duty": True, "trades": ["plumber"]})

        photo = _upload(api, hirer)
        job = _job(api, hirer, loc, photo=photo)
        msg = ws_worker.receive_json()
        assert msg["event"] == "job.created" and msg["data"]["job_id"] == job["id"]

        claimed = api.post(f"{V1}/jobs/{job['id']}/accept", headers=worker)
        assert claimed.status_code == 201, claimed.text
        aid = claimed.json()["assignment_id"]
        msg = ws_client.receive_json()
        assert msg["event"] == "assignment.confirmed"
        assert msg["data"]["my_role"] == "DEMAND"
        assert msg["data"]["start_code"] and msg["data"]["qr_token"]

        started = api.post(
            f"{V1}/assignments/{aid}/start", json={"start_code": msg["data"]["start_code"]}, headers=worker
        )
        assert started.status_code == 200, started.text
        msg = ws_client.receive_json()
        assert msg["event"] == "assignment.started" and msg["data"]["assignment_id"] == aid


# ---------------------------------------------------------------- 6. supply line + project feed


def test_supply_and_project_feed(api: TestClient) -> None:
    hirer, _ = _token_with(api, "demand", "Project Hirer")
    loc = _locality(api, hirer)
    worker, _, _ = _worker(api, "Project Worker", loc)

    # Supply: public counts for the line above "Post job" (no sign-in).
    sup = api.get(f"{V1}/catalog/supply", params={"trade_code": "plumber", "lat": loc["lat"], "lng": loc["lng"]})
    assert sup.status_code == 200, sup.text
    body = sup.json()
    assert body["workers_nearby"] >= 1 and body["available_now"] >= 1
    assert body["typical_accept_min"] is None or body["typical_accept_min"] >= 1

    # A PROJECT job reaches the worker's apply feed with description and the client's first name.
    job = api.post(
        f"{V1}/jobs",
        json={
            "demand_type": "PROJECT",
            "title": "Bathroom pipes for 3 days",
            "description": "Replace all old pipes",
            "locality_id": loc["id"],
            "start_at": "2027-01-10T09:00:00+05:30",
            "duration_days": 3,
            "positions": [{"trade_code": "plumber", "pay_paise": 90000, "pay_unit": "DAY"}],
        },
        headers=hirer,
    )
    assert job.status_code == 201, job.text
    assert api.post(f"{V1}/jobs/{job.json()['id']}/publish", headers=hirer).status_code == 200
    feed = api.get(f"{V1}/jobs", params={"view": "feed"}, headers=worker).json()["items"]
    item = next(i for i in feed if i["job_id"] == job.json()["id"])
    assert item["description"] == "Replace all old pipes" and item["client_name"] == "Project"
    assert item["trade_label"] == "Plumber" and item["pay_negotiable"] is False

    applied = api.post(f"{V1}/positions/{item['position_id']}/applications", json={"message": "Free"}, headers=worker)
    assert applied.status_code == 201, applied.text
    apps = api.get(f"{V1}/jobs/{job.json()['id']}/applications", headers=hirer).json()["items"]
    selected = api.post(f"{V1}/applications/{apps[0]['id']}/select", headers=hirer)
    assert selected.status_code == 200, selected.text
