"""End-to-end marketplace flows against the real database (Supabase or the Docker PostgreSQL).

1. Instant dispatch: publish -> top workers get offers -> first to accept is hired, the second
   gets 409 -> start -> complete -> both review -> reputation moves from the 4.0 prior.
2. Pick from the ranked list: the hirer offers a PROJECT position to a chosen worker.
3. Application: a worker applies from the feed and the hirer selects them.

Workers are placed ~100 m from a seeded locality with 15 years' experience and every skill,
so they rank above any demo data that may also be in the database.
"""

import io
import uuid
from datetime import UTC, datetime, timedelta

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
def pause_test_workers(api: TestClient):
    """Hide this test's workers again, so leftovers never outrank the next run's workers."""
    yield
    while _created:
        api.post(f"{V1}/worker/profile/pause", headers=_created.pop())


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


def _worker(api: TestClient, name: str, loc: dict, *, photo: bool = False) -> tuple[dict, uuid.UUID]:
    h, uid = _token_with(api, "worker", name)
    photo_id = None
    if photo:
        up = api.post(
            f"{V1}/media", data={"kind": "PROFILE_PHOTO"}, files={"file": ("me.png", _png(), "image/png")}, headers=h
        )
        assert up.status_code == 201, up.text
        photo_id = up.json()["media_id"]
    profile = {
        "display_name": name,
        "locality_id": loc["id"],
        "lat": loc["lat"] + 0.0009,
        "lng": loc["lng"],
        "service_radius_km": 10,
        "photo_media_id": photo_id,
        "skills": ["pipe_repair", "leak_fixing"],
        "trades": [
            {"trade_code": "plumber", "is_primary": True, "experience_years": 15, "expected_daily_paise": 70000}
        ],
    }
    res = api.put(f"{V1}/worker/profile", json=profile, headers=h)
    assert res.status_code == 200, res.text
    assert res.json()["publication_state"] == "DRAFT"
    assert api.post(f"{V1}/worker/profile/publish", headers=h).json()["publication_state"] == "PUBLISHED"
    assert api.put(f"{V1}/worker/availability", json={"available_now": True}, headers=h).json()["available_now"]
    _created.append(h)
    return h, uid


@pytest.fixture
def local_media(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "media_store", "local")


def test_instant_dispatch_first_accept_wins(api: TestClient, local_media: None) -> None:
    hirer, hirer_id = _token_with(api, "demand", "Test Hirer")
    loc = _locality(api, hirer)
    w1, w1_id = _worker(api, "Worker One", loc, photo=True)
    w2, w2_id = _worker(api, "Worker Two", loc)

    job = api.post(
        f"{V1}/jobs",
        headers=hirer,
        json={
            "demand_type": "INSTANT",
            "title": "Kitchen tap leaking",
            "locality_id": loc["id"],
            "arrive_within_min": 60,
            "address_line": "House 12, Lane 3",
            "positions": [
                {"trade_code": "plumber", "required_skills": ["pipe_repair", "leak_fixing"], "pay_paise": 80000}
            ],
        },
    )
    assert job.status_code == 201, job.text
    job = job.json()
    position_id = job["positions"][0]["id"]

    ranked = api.get(f"{V1}/positions/{position_id}/candidates", headers=hirer).json()["items"]
    top_ids = [c["user_id"] for c in ranked[:5]]
    assert str(w1_id) in top_ids and str(w2_id) in top_ids
    assert ranked[0]["score"] >= ranked[-1]["score"] and ranked[0]["reasons"]

    published = api.post(f"{V1}/jobs/{job['id']}/publish", headers=hirer).json()
    assert published["status"] == "OPEN" and published["dispatch"]["status"] == "ACTIVE"
    assert len(published["dispatch"]["offers"]) <= settings.instant_dispatch_batch

    offer1 = next(o for o in api.get(f"{V1}/offers", headers=w1).json()["items"] if o["job_id"] == job["id"])
    offer2 = next(o for o in api.get(f"{V1}/offers", headers=w2).json()["items"] if o["job_id"] == job["id"])
    assert "address_line" not in offer1  # exact address only after hiring

    won = api.post(f"{V1}/offers/{offer1['id']}/accept", headers=w1)
    assert won.status_code == 200, won.text
    kinds = [n["kind"] for n in api.get(f"{V1}/notifications", headers=w1).json()["items"]]
    assert "OFFER_FILLED" not in kinds  # only the others hear that the job is gone
    lost = api.post(f"{V1}/offers/{offer2['id']}/accept", headers=w2)
    assert lost.status_code == 409 and lost.json()["error"]["code"] in ("OFFER_FILLED", "POSITION_ALREADY_FILLED")

    state = api.get(f"{V1}/jobs/{job['id']}/dispatch", headers=hirer).json()
    assert state["job_status"] == "FILLED" and state["dispatch_status"] == "FILLED"
    assert [h["worker_user_id"] for h in state["hired"]] == [str(w1_id)]

    aid = won.json()["assignment_id"]
    detail = api.get(f"{V1}/assignments/{aid}", headers=w1).json()
    assert detail["address_line"] == "House 12, Lane 3" and detail["contact_phone"].startswith("+91")
    assert api.post(f"{V1}/assignments/{aid}/start", headers=hirer).status_code == 403  # only the worker starts
    assert "start_code" not in detail  # the worker never sees the start code
    code = api.get(f"{V1}/assignments/{aid}", headers=hirer).json()["start_code"]
    assert api.post(f"{V1}/assignments/{aid}/start", headers=w1).status_code == 422  # no code
    started = api.post(f"{V1}/assignments/{aid}/start", json={"start_code": code}, headers=w1)
    assert started.json()["status"] == "IN_PROGRESS"
    assert api.post(f"{V1}/assignments/{aid}/complete", headers=hirer).json()["status"] == "COMPLETED"

    r = api.put(f"{V1}/assignments/{aid}/review", json={"overall_score": 5, "comment": "Quick and tidy"}, headers=hirer)
    assert r.status_code == 201, r.text
    assert api.put(f"{V1}/assignments/{aid}/review", json={"overall_score": 4}, headers=hirer).status_code == 409
    assert api.put(f"{V1}/assignments/{aid}/review", json={"overall_score": 4}, headers=w1).status_code == 201

    rep = api.get(f"{V1}/users/{w1_id}/reviews", headers=hirer).json()
    worker_rep = next(x for x in rep["reputation"] if x["as_role"] == "WORKER")
    assert float(worker_rep["smoothed_score"]) == pytest.approx((5 * 4.0 + 5) / 6, abs=0.01)  # prior 4.0, m = 5

    public = api.get(f"{V1}/workers/{w1_id}", headers=hirer).json()
    assert public["photo_url"] and "base_location" not in public and public["reputation"]["review_count"] == 1
    kinds = {n["kind"] for n in api.get(f"{V1}/notifications", headers=w2).json()["items"]}
    assert {"OFFER_RECEIVED", "OFFER_FILLED"} <= kinds


def test_hirer_picks_worker_from_ranked_list(api: TestClient) -> None:
    hirer, _ = _token_with(api, "demand", "Picky Hirer")
    loc = _locality(api, hirer)
    w, w_id = _worker(api, "Chosen Worker", loc)
    start = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    job = api.post(
        f"{V1}/jobs",
        headers=hirer,
        json={
            "demand_type": "PROJECT",
            "title": "Bathroom pipe work",
            "locality_id": loc["id"],
            "start_at": start,
            "duration_days": 3,
            "positions": [{"trade_code": "plumber", "pay_paise": 90000}],
        },
    ).json()
    api.post(f"{V1}/jobs/{job['id']}/publish", headers=hirer)
    pos = job["positions"][0]["id"]
    assert str(w_id) in [
        c["user_id"] for c in api.get(f"{V1}/positions/{pos}/candidates", headers=hirer).json()["items"]
    ]

    sent = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": str(w_id)}, headers=hirer)
    assert sent.status_code == 201, sent.text
    again = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": str(w_id)}, headers=hirer)
    assert again.status_code == 409
    accepted = api.post(f"{V1}/offers/{sent.json()['offer_id']}/accept", headers=w)
    assert accepted.status_code == 200, accepted.text


def test_worker_applies_and_hirer_selects(api: TestClient) -> None:
    hirer, _ = _token_with(api, "demand", "Employer Hirer")
    loc = _locality(api, hirer)
    w, w_id = _worker(api, "Applicant Worker", loc)
    job = api.post(
        f"{V1}/jobs",
        headers=hirer,
        json={
            "demand_type": "EMPLOYMENT",
            "title": "Full-time plumber for apartments",
            "locality_id": loc["id"],
            "employment_type": "FULL_TIME",
            "positions": [{"trade_code": "plumber", "pay_paise": 2000000, "pay_unit": "MONTH"}],
        },
    ).json()
    api.post(f"{V1}/jobs/{job['id']}/publish", headers=hirer)

    feed = api.get(f"{V1}/jobs", params={"view": "feed"}, headers=w).json()["items"]
    item = next(i for i in feed if i["job_id"] == job["id"])
    applied = api.post(f"{V1}/positions/{item['position_id']}/applications", json={"message": "5 km away"}, headers=w)
    assert applied.status_code == 201, applied.text
    assert applied.json()["match_score"] is not None

    apps = api.get(f"{V1}/jobs/{job['id']}/applications", headers=hirer).json()["items"]
    assert apps[0]["worker_user_id"] == str(w_id)
    chosen = api.post(f"{V1}/applications/{apps[0]['id']}/select", headers=hirer)
    assert chosen.status_code == 200, chosen.text
    assert api.get(f"{V1}/jobs/{job['id']}", headers=hirer).json()["status"] == "FILLED"
