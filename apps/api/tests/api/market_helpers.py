"""Builders for marketplace tests: a hirer, a published worker and a job, through the real API."""

import io
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from PIL import Image

from tests.api.auth_helpers import bearer, sign_in
from tests.conftest import random_phone

V1 = "/api/v1"


class Person:
    """A signed-in user: auth headers and id."""

    def __init__(self, headers: dict[str, str], user_id: str, phone: str) -> None:
        self.h, self.id, self.phone = headers, user_id, phone


def person(api: TestClient, cap: str, name: str) -> Person:
    phone = random_phone()
    body = sign_in(api, phone)
    h = bearer(body["access_token"])
    assert api.patch(f"{V1}/me", json={"expected_version": 1, "display_name": name}, headers=h).status_code == 200
    extra = {"demand_display_name": name} if cap == "demand" else None
    res = api.post(f"{V1}/me/capabilities/{cap}", json=extra, headers=h | {"Idempotency-Key": uuid.uuid4().hex})
    assert res.status_code == 201, res.text
    return Person(bearer(res.json()["access_token"]), body["user"]["id"], phone)


def locality(api: TestClient, p: Person) -> dict[str, Any]:
    return api.get(f"{V1}/catalog/localities", params={"q": "Sector 14"}, headers=p.h).json()["items"][0]


def worker(api: TestClient, name: str) -> Person:
    """A published, available plumber close to the test locality."""
    p = person(api, "worker", name)
    loc = locality(api, p)
    profile = {
        "display_name": name,
        "locality_id": loc["id"],
        "lat": loc["lat"] + 0.0009,
        "lng": loc["lng"],
        "service_radius_km": 10,
        "skills": ["pipe_repair"],
        "trades": [{"trade_code": "plumber", "is_primary": True, "experience_years": 15}],
    }
    assert api.put(f"{V1}/worker/profile", json=profile, headers=p.h).status_code == 200
    assert api.post(f"{V1}/worker/profile/publish", headers=p.h).status_code == 200
    assert api.put(f"{V1}/worker/availability", json={"available_now": True}, headers=p.h).status_code == 200
    return p


def job(api: TestClient, hirer: Person, kind: str = "PROJECT", *, openings: int = 1, publish: bool = True) -> dict:
    loc = locality(api, hirer)
    body: dict[str, Any] = {
        "demand_type": kind,
        "title": "Fix the kitchen tap",
        "description": "It drips all night",
        "locality_id": loc["id"],
        "address_line": "House 12, Lane 3",
        "positions": [{"trade_code": "plumber", "pay_paise": 80000, "openings": openings}],
    }
    if kind == "INSTANT":
        body["arrive_within_min"] = 60
    else:
        body |= {"start_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(), "duration_days": 2}
    res = api.post(f"{V1}/jobs", json=body, headers=hirer.h)
    assert res.status_code == 201, res.text
    out = res.json()
    if publish:
        res = api.post(f"{V1}/jobs/{out['id']}/publish", headers=hirer.h)
        assert res.status_code == 200, res.text
        out = res.json()
    return out


def hire(api: TestClient, hirer: Person, w: Person, the_job: dict) -> str:
    """Offer the job's first position to `w`, accept it, and return the assignment id."""
    pos = the_job["positions"][0]["id"]
    offer = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": w.id}, headers=hirer.h)
    assert offer.status_code == 201, offer.text
    res = api.post(f"{V1}/offers/{offer.json()['offer_id']}/accept", headers=w.h)
    assert res.status_code == 200, res.text
    return res.json()["assignment_id"]


def start(api: TestClient, hirer: Person, w: Person, assignment_id: str) -> None:
    code = api.get(f"{V1}/assignments/{assignment_id}", headers=hirer.h).json()["start_code"]
    res = api.post(f"{V1}/assignments/{assignment_id}/start", json={"start_code": code}, headers=w.h)
    assert res.status_code == 200, res.text


def photo(api: TestClient, p: Person, kind: str = "JOB_PHOTO") -> str:
    buf = io.BytesIO()
    Image.new("RGB", (40, 30), "orange").save(buf, "PNG")
    res = api.post(
        f"{V1}/media", data={"kind": kind}, files={"file": ("p.png", buf.getvalue(), "image/png")}, headers=p.h
    )
    assert res.status_code == 201, res.text
    return res.json()["media_id"]


def hand_in(api: TestClient, w: Person, assignment_id: str) -> str:
    """The worker hands the work in with a photo. Returns the photo's media id."""
    media_id = photo(api, w)
    res = api.post(
        f"{V1}/assignments/{assignment_id}/completion",
        json={"after_photo_media_id": media_id, "completion_note": "Done", "payment_received_confirmed": True},
        headers=w.h,
    )
    assert res.status_code == 200, res.text
    return media_id
