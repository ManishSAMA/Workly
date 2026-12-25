"""Blocks, reports and moderation, worker search, reviews, notification settings, export, deletion,
picture access and session checks."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.modules.privacy import deletion
from tests.api.auth_helpers import run_sql, sign_in
from tests.api.market_helpers import V1, Person, hand_in, hire, job, locality, person, photo, start, worker
from tests.api.test_lifecycle import run_task
from tests.conftest import requires_db

pytestmark = requires_db


@pytest.fixture(autouse=True)
def local_media(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "media_store", "local")


def make_admin(p: Person, role: str) -> None:
    run_sql(
        "INSERT INTO admin_role_grants (id, user_id, role, granted_by, reason) VALUES (:id, :u, :r, :u, 'test grant')",
        {"id": uuid.uuid4(), "u": uuid.UUID(p.id), "r": role},
    )


def finished_hire(api: TestClient) -> tuple[Person, Person, str]:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    aid = hire(api, hirer, w, job(api, hirer))
    start(api, hirer, w, aid)
    hand_in(api, w, aid)
    assert api.post(f"{V1}/assignments/{aid}/completion", headers=hirer.h).status_code == 200
    return hirer, w, aid


def test_block_hides_both_ways_and_ends_the_open_offer(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    j = job(api, hirer)
    pos = j["positions"][0]["id"]
    offer = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": w.id}, headers=hirer.h).json()["offer_id"]
    assert api.post(f"{V1}/blocks", json={"user_id": hirer.id}, headers=w.h).status_code == 204

    assert api.post(f"{V1}/offers/{offer}/accept", headers=w.h).status_code == 409
    feed = api.get(f"{V1}/jobs", params={"view": "feed"}, headers=w.h).json()["items"]
    assert j["id"] not in [i["job_id"] for i in feed]
    assert api.get(f"{V1}/jobs/{j['id']}", headers=w.h).status_code == 404
    assert api.get(f"{V1}/workers/{w.id}", headers=hirer.h).status_code == 404
    again = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": w.id}, headers=hirer.h)
    assert again.status_code == 422

    assert [b["user_id"] for b in api.get(f"{V1}/blocks", headers=w.h).json()["items"]] == [hirer.id]
    assert api.get(f"{V1}/blocks", headers=hirer.h).json()["items"] == []  # nobody is told they were blocked
    assert api.delete(f"{V1}/blocks/{hirer.id}", headers=w.h).status_code == 204
    assert api.get(f"{V1}/workers/{w.id}", headers=hirer.h).status_code == 200


def test_report_goes_through_moderation_and_takes_the_review_down(api: TestClient) -> None:
    hirer, w, aid = finished_hire(api)
    review = {"overall_score": 1, "comment": "Rude words here"}
    rid = api.put(f"{V1}/assignments/{aid}/review", json=review, headers=hirer.h).json()["review_id"]
    report = {
        "target_type": "REVIEW",
        "target_id": rid,
        "category": "INAPPROPRIATE_CONTENT",
        "description": "This is abusive and untrue",
    }
    made = api.post(f"{V1}/reports", json=report, headers=w.h)
    assert made.status_code == 201, made.text
    assert api.post(f"{V1}/reports", json=report, headers=w.h).status_code == 409  # one open report per thing
    report_id = made.json()["id"]
    assert api.get(f"{V1}/reports/{report_id}", headers=hirer.h).status_code == 404  # only the reporter sees it
    assert api.get(f"{V1}/admin/reports", headers=w.h).status_code == 403

    mod = person(api, "demand", "Meera Moderator")
    make_admin(mod, "MODERATOR")
    url = f"{V1}/admin/reports/{report_id}"
    assert api.post(f"{url}/assign", headers=mod.h).json()["status"] == "ASSIGNED"
    assert api.post(f"{url}/notes", json={"body": "Checked the wording"}, headers=mod.h).status_code == 201
    detail = api.get(url, headers=mod.h).json()
    assert (detail["target"]["text"], len(detail["notes"])) == ("Rude words here", 1)
    wrong = api.post(f"{url}/resolve", json={"outcome": "JOB_SUSPENDED", "reason": "not a job"}, headers=mod.h)
    assert wrong.status_code == 409
    done = {"outcome": "CONTENT_REMOVED", "reason": "The review broke our rules"}
    assert api.post(f"{url}/resolve", json=done, headers=mod.h).status_code == 200

    about = api.get(f"{V1}/users/{w.id}/reviews", headers=hirer.h).json()
    assert about["items"] == []
    assert about["reputation"][0]["published_review_count"] == 0
    mine = api.get(f"{V1}/reports/{report_id}", headers=w.h).json()
    assert (mine["status"], mine["outcome_reason"]) == ("RESOLVED", "The review broke our rules")


def test_suspension_by_report_signs_the_person_out_at_once(api: TestClient) -> None:
    hirer, bad = person(api, "demand", "Asha Hirer"), person(api, "demand", "Fake Person")
    assert api.get(f"{V1}/jobs", headers=bad.h).status_code == 200
    report = {"target_type": "USER", "target_id": bad.id, "category": "FRAUD", "description": "Asked me for money"}
    rid = api.post(f"{V1}/reports", json=report, headers=hirer.h).json()["id"]
    mod = person(api, "demand", "Meera Moderator")
    make_admin(mod, "MODERATOR")
    body = {"outcome": "ACCOUNT_SUSPENDED", "reason": "Confirmed fraud"}
    assert api.post(f"{V1}/admin/reports/{rid}/resolve", json=body, headers=mod.h).status_code == 200
    assert api.get(f"{V1}/jobs", headers=bad.h).status_code == 401  # any route, not only /me


def test_review_response_and_my_reviews(api: TestClient) -> None:
    hirer, w, aid = finished_hire(api)
    assert len(api.get(f"{V1}/me/reviews", headers=hirer.h).json()["to_write"]) == 1
    rid = api.put(f"{V1}/assignments/{aid}/review", json={"overall_score": 4}, headers=hirer.h).json()["review_id"]
    answer = {"body": "Thank you, call me any time"}
    assert api.post(f"{V1}/reviews/{rid}/response", json=answer, headers=hirer.h).status_code == 404
    assert api.post(f"{V1}/reviews/{rid}/response", json=answer, headers=w.h).status_code == 201
    assert api.post(f"{V1}/reviews/{rid}/response", json=answer, headers=w.h).status_code == 409
    mine = api.get(f"{V1}/me/reviews", headers=w.h).json()
    assert (mine["received"][0]["response"], mine["received"][0]["other_name"]) == (answer["body"], "Asha Hirer")
    assert api.get(f"{V1}/me/reviews", headers=hirer.h).json()["to_write"] == []


def test_worker_search_filters(api: TestClient) -> None:
    hirer = person(api, "demand", "Asha Hirer")
    name = f"Zoya {uuid.uuid4().hex[:8]}"
    name = "".join(c for c in name if not c.isdigit())
    w = worker(api, name)
    loc = locality(api, hirer)

    def find(**params: object) -> list[dict]:
        res = api.get(f"{V1}/workers", params={"q": name} | params, headers=hirer.h)
        assert res.status_code == 200, res.text
        return res.json()["items"]

    [hit] = find(trade="plumber", lat=loc["lat"], lng=loc["lng"], available_now=True)
    assert (hit["user_id"], hit["trade_code"]) == (w.id, "plumber")
    assert hit["distance_km"] < 2
    assert not {"base_location", "phone_e164", "lat", "lng"} & hit.keys()
    assert find(trade="electrician") == []
    assert find(lat=loc["lat"] + 3, lng=loc["lng"]) == []
    assert find(min_rating=4) == []  # nobody has rated them yet
    assert find(q="100%") == []  # % is text, not a wildcard
    assert api.get(f"{V1}/workers", headers=w.h).status_code == 403


def test_muted_notifications_are_not_written(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    off = api.put(f"{V1}/notifications/preferences", json={"groups": {"APPLICATIONS": False}}, headers=hirer.h)
    assert off.json()["groups"] == {"APPLICATIONS": False, "REVIEWS": True, "JOB_CLOSING": True}
    pos = job(api, hirer)["positions"][0]["id"]
    assert api.post(f"{V1}/positions/{pos}/applications", json={}, headers=w.h).status_code == 201
    assert api.get(f"{V1}/notifications", headers=hirer.h).json()["items"] == []
    bad = api.put(f"{V1}/notifications/preferences", json={"groups": {"OFFERS": False}}, headers=hirer.h)
    assert bad.status_code == 422


def test_export_holds_own_data_and_is_limited(api: TestClient) -> None:
    hirer, w, _ = finished_hire(api)
    data = api.get(f"{V1}/privacy/export", headers=w.h)
    assert data.status_code == 200, data.text
    assert data.json()["account"]["phone_e164"] == w.phone
    assert hirer.phone not in data.text
    assert api.get(f"{V1}/privacy/export", headers=w.h).status_code == 200
    assert api.get(f"{V1}/privacy/export", headers=w.h).status_code == 429


def test_deletion_waits_can_be_stopped_and_then_erases(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    aid = hire(api, hirer, w, job(api, hirer))
    refused = api.post(f"{V1}/me/deletion-request", headers=w.h)
    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "LIVE_ASSIGNMENTS")
    start(api, hirer, w, aid)
    hand_in(api, w, aid)
    api.post(f"{V1}/assignments/{aid}/completion", headers=hirer.h)
    api.put(f"{V1}/assignments/{aid}/review", json={"overall_score": 5, "comment": "Nice"}, headers=w.h)

    assert api.post(f"{V1}/me/deletion-request", headers=w.h).status_code == 202
    assert api.get(f"{V1}/me", headers=w.h).json()["deletion_scheduled_for"]
    assert api.get(f"{V1}/workers/{w.id}", headers=hirer.h).status_code == 404  # hidden at once
    assert api.delete(f"{V1}/me/deletion-request", headers=w.h).status_code == 204
    assert api.get(f"{V1}/me", headers=w.h).json()["status"] == "ACTIVE"

    assert api.post(f"{V1}/me/deletion-request", headers=w.h).status_code == 202
    run_task(deletion.execute_due)
    assert api.get(f"{V1}/me", headers=w.h).status_code == 200  # the grace period is not over
    run_sql(
        "UPDATE privacy_requests SET scheduled_for = now() - interval '1 hour' "
        "WHERE user_id = :u AND status = 'SUBMITTED'",
        {"u": uuid.UUID(w.id)},
    )
    run_task(deletion.execute_due)
    from app.modules.identity import public as identity_public

    identity_public.forget(uuid.UUID(w.id))
    assert api.get(f"{V1}/me", headers=w.h).status_code == 401
    kept = api.get(f"{V1}/users/{hirer.id}/reviews", headers=hirer.h).json()["items"][0]
    assert (kept["comment"], kept["reviewer_name"]) == ("Nice", "Deleted user")
    assert sign_in(api, w.phone)["user"]["is_new"] is True  # the number is free for a fresh account


def test_job_pictures_are_not_for_everybody(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    stranger = worker(api, "Sunil Worker")
    aid = hire(api, hirer, w, job(api, hirer))
    start(api, hirer, w, aid)
    proof = hand_in(api, w, aid)
    assert api.get(f"{V1}/media/{proof}", headers=hirer.h).status_code == 200
    assert api.get(f"{V1}/media/{proof}", headers=stranger.h).status_code == 404
    portfolio = photo(api, w, "PORTFOLIO")
    assert api.get(f"{V1}/media/{portfolio}", headers=stranger.h).status_code == 200


def test_work_history_shows_on_the_public_profile(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    item = {"trade_code": "plumber", "title": "Hotel bathrooms", "start_year": 2019, "end_year": 2021}
    made = api.post(f"{V1}/worker/work-history", json=item, headers=w.h)
    assert made.status_code == 201, made.text
    bad = item | {"end_year": 2010}
    assert api.post(f"{V1}/worker/work-history", json=bad, headers=w.h).status_code == 422
    shown = api.get(f"{V1}/workers/{w.id}", headers=hirer.h).json()["work_history"]
    assert [h["title"] for h in shown] == ["Hotel bathrooms"]
    assert api.delete(f"{V1}/worker/work-history/{made.json()['id']}", headers=w.h).status_code == 204


def test_admin_system_analytics_and_job_detail(api: TestClient) -> None:
    hirer = person(api, "demand", "Asha Hirer")
    j = job(api, hirer)
    admin = person(api, "demand", "Sana Admin")
    make_admin(admin, "SUPER_ADMIN")
    assert len(api.get(f"{V1}/admin/metrics/trends", params={"days": 7}, headers=admin.h).json()["days"]) == 7
    assert "worker_ok" in api.get(f"{V1}/admin/system", headers=admin.h).json()
    assert api.get(f"{V1}/admin/match-config", headers=admin.h).json()["weights"]
    detail = api.get(f"{V1}/admin/jobs/{j['id']}", headers=admin.h).json()
    assert detail["owner_name"] == "Asha Hirer"
    assert "address_line" not in detail
    assert api.get(f"{V1}/admin/reviews", headers=admin.h).status_code == 200
