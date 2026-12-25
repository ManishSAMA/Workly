"""What happens to jobs, offers and hires over time, and the rules that protect a hire."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.modules.hiring import lifecycle
from tests.api.auth_helpers import run_sql
from tests.api.market_helpers import V1, hand_in, hire, job, person, start, worker
from tests.conftest import requires_db

pytestmark = requires_db


@pytest.fixture(autouse=True)
def local_media(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "media_store", "local")


def run_task(task: Callable[..., Any]) -> Any:
    """Run one background task the way the worker does, on its own engine."""
    import asyncio

    from app.infra.db.engine import create_engine, create_sessionmaker

    async def go() -> Any:
        engine = create_engine()
        try:
            return await task(create_sessionmaker(engine))
        finally:
            await engine.dispose()

    return asyncio.run(go())


def status_of(api: TestClient, p: Any, job_id: str) -> str:
    return api.get(f"{V1}/jobs/{job_id}", headers=p.h).json()["status"]


def test_job_nobody_took_expires_and_can_be_reposted_as_the_same_kind(api: TestClient) -> None:
    hirer = person(api, "demand", "Asha Hirer")
    j = job(api, hirer)
    run_sql("UPDATE jobs SET expires_at = now() - interval '1 minute' WHERE id = :j", {"j": j["id"]})
    run_task(lifecycle.expire_jobs)
    assert status_of(api, hirer, j["id"]) == "EXPIRED"
    kinds = [n["kind"] for n in api.get(f"{V1}/notifications", headers=hirer.h).json()["items"]]
    assert "JOB_EXPIRED" in kinds
    again = api.post(f"{V1}/jobs/{j['id']}/repost", headers=hirer.h)
    assert again.status_code == 201, again.text
    assert (again.json()["demand_type"], again.json()["duration_days"]) == ("PROJECT", 2)
    assert api.post(f"{V1}/jobs/{again.json()['id']}/publish", headers=hirer.h).status_code == 200


def test_partly_filled_job_keeps_its_worker_when_time_runs_out(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    j = job(api, hirer, openings=3)
    aid = hire(api, hirer, w, j)
    run_sql("UPDATE jobs SET expires_at = now() - interval '1 minute' WHERE id = :j", {"j": j["id"]})
    run_task(lifecycle.expire_jobs)
    assert status_of(api, hirer, j["id"]) == "FILLED"
    start(api, hirer, w, aid)
    hand_in(api, w, aid)
    assert api.post(f"{V1}/assignments/{aid}/completion", headers=hirer.h).json()["status"] == "COMPLETED"
    assert status_of(api, hirer, j["id"]) == "COMPLETED"


def test_unanswered_completion_confirms_itself_unless_reported(api: TestClient) -> None:
    hirer = person(api, "demand", "Asha Hirer")
    ids = []
    for name in ("Ravi Worker", "Sunil Worker"):
        w = worker(api, name)
        aid = hire(api, hirer, w, job(api, hirer))
        start(api, hirer, w, aid)
        hand_in(api, w, aid)
        run_sql(
            "UPDATE assignments SET completion_initiated_at = now() - interval '80 hours' WHERE id = :a", {"a": aid}
        )
        ids.append(aid)
    report = {
        "target_type": "ASSIGNMENT",
        "target_id": ids[1],
        "category": "COMPLETION_DISPUTE",
        "description": "The tap still drips",
    }
    assert api.post(f"{V1}/reports", json=report, headers=hirer.h).status_code == 201
    run_task(lifecycle.auto_confirm_completions)
    states = [api.get(f"{V1}/assignments/{a}", headers=hirer.h).json()["status"] for a in ids]
    assert states == ["COMPLETED", "COMPLETION_PENDING"]


def test_nobody_can_skip_the_handshake_or_the_proof(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    aid = hire(api, hirer, w, job(api, hirer))
    # Not started yet: nobody can close it.
    assert api.post(f"{V1}/assignments/{aid}/complete", headers=hirer.h).status_code == 409
    start(api, hirer, w, aid)
    # The worker has to hand in proof; the shortcut is for the hirer only.
    assert api.post(f"{V1}/assignments/{aid}/complete", headers=w.h).status_code == 403
    hand_in(api, w, aid)
    # Handed-in work can be confirmed or reported, not cancelled away.
    assert api.post(f"{V1}/assignments/{aid}/cancel", json={}, headers=hirer.h).status_code == 409


def test_start_code_cannot_be_guessed_forever(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    aid = hire(api, hirer, w, job(api, hirer))
    code = api.get(f"{V1}/assignments/{aid}", headers=hirer.h).json()["start_code"]
    wrong = "000000" if code != "000000" else "111111"
    answers = [
        api.post(f"{V1}/assignments/{aid}/start", json={"start_code": wrong}, headers=w.h).status_code
        for _ in range(11)
    ]
    assert answers == [422] * 10 + [429]


def test_cancelled_instant_hire_reopens_the_job_for_others(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    j = job(api, hirer, "INSTANT")
    aid = api.post(f"{V1}/jobs/{j['id']}/accept", headers=w.h).json()["assignment_id"]
    run_sql("UPDATE jobs SET expires_at = now() - interval '1 minute' WHERE id = :j", {"j": j["id"]})
    assert api.post(f"{V1}/assignments/{aid}/cancel", json={}, headers=w.h).status_code == 200
    after = api.get(f"{V1}/jobs/{j['id']}", headers=hirer.h).json()
    assert (after["status"], after["dispatch_status"]) == ("OPEN", "FALLBACK")
    run_task(lifecycle.expire_jobs)  # it got a new deadline, so it stays open
    assert status_of(api, hirer, j["id"]) == "OPEN"


def test_one_instant_job_at_a_time(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    first, second = job(api, hirer, "INSTANT"), job(api, hirer, "INSTANT")
    assert api.post(f"{V1}/jobs/{first['id']}/accept", headers=w.h).status_code == 201
    res = api.post(f"{V1}/jobs/{second['id']}/accept", headers=w.h)
    assert (res.status_code, res.json()["error"]["code"]) == (409, "ALREADY_ON_A_JOB")


def test_expired_job_takes_no_offers_or_applications(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    j = job(api, hirer)
    pos = j["positions"][0]["id"]
    run_sql("UPDATE jobs SET expires_at = now() - interval '1 minute' WHERE id = :j", {"j": j["id"]})
    offer = api.post(f"{V1}/positions/{pos}/offers", json={"worker_user_id": w.id}, headers=hirer.h)
    assert (offer.status_code, offer.json()["error"]["code"]) == (409, "JOB_EXPIRED")
    assert api.post(f"{V1}/positions/{pos}/applications", json={}, headers=w.h).status_code == 404


def test_cancelling_a_draft_removes_it(api: TestClient) -> None:
    hirer = person(api, "demand", "Asha Hirer")
    j = job(api, hirer, publish=False)
    assert api.post(f"{V1}/jobs/{j['id']}/cancel", json={}, headers=hirer.h).json()["status"] == "DELETED"
    assert api.get(f"{V1}/jobs/{j['id']}", headers=hirer.h).status_code == 404


def test_application_can_be_withdrawn_sent_again_and_rejected(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    j = job(api, hirer)
    pos = j["positions"][0]["id"]
    seen = api.get(f"{V1}/jobs/{j['id']}", headers=w.h).json()
    assert "address_line" not in seen
    assert seen["hirer"]["first_name"] == "Asha"

    first = api.post(f"{V1}/positions/{pos}/applications", json={"message": "I am near"}, headers=w.h).json()
    assert first["match_score"] is not None
    assert api.post(f"{V1}/applications/{first['application_id']}/withdraw", headers=w.h).status_code == 200
    second = api.post(f"{V1}/positions/{pos}/applications", json={}, headers=w.h).json()["application_id"]
    assert api.post(f"{V1}/applications/{second}/reject", headers=w.h).status_code == 403  # not a hirer
    assert api.post(f"{V1}/applications/{second}/reject", headers=hirer.h).status_code == 200
    mine = api.get(f"{V1}/applications", headers=w.h).json()["items"]
    assert [a["status"] for a in mine] == ["REJECTED", "WITHDRAWN"]
    assert api.post(f"{V1}/applications/{second}/select", headers=hirer.h).status_code == 409


def test_offer_detail_is_private_and_hides_the_address(api: TestClient) -> None:
    hirer, w, other = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker"), worker(api, "Sunil Worker")
    j = job(api, hirer)
    sent = api.post(
        f"{V1}/positions/{j['positions'][0]['id']}/offers", json={"worker_user_id": w.id}, headers=hirer.h
    ).json()
    offer = api.get(f"{V1}/offers/{sent['offer_id']}", headers=w.h).json()
    assert (offer["status"], offer["description"], offer["hirer_name"]) == ("SENT", "It drips all night", "Asha")
    assert "address_line" not in offer
    assert api.get(f"{V1}/offers/{sent['offer_id']}", headers=other.h).status_code == 404


def test_saving_a_profile_without_a_point_keeps_the_pin(api: TestClient) -> None:
    w = worker(api, "Ravi Worker")
    before = api.get(f"{V1}/worker/profile", headers=w.h).json()
    body = {
        "display_name": "Ravi Kumar",
        "locality_id": before["locality_id"],
        "service_radius_km": 12,
        "skills": ["pipe_repair"],
        "trades": [{"trade_code": "plumber", "is_primary": True, "experience_years": 15}],
    }
    assert api.put(f"{V1}/worker/profile", json=body, headers=w.h).status_code == 200
    after = api.get(f"{V1}/worker/profile", headers=w.h).json()
    assert after["display_name"] == "Ravi Kumar"
    assert after["locality"] == before["locality"]  # the public point is worked out from the pin


def test_a_worker_takes_one_instant_job_at_a_time(api: TestClient) -> None:
    hirer, w = person(api, "demand", "Asha Hirer"), worker(api, "Ravi Worker")
    offers = []
    for _ in range(2):
        j = job(api, hirer, "INSTANT")
        mine = [o for o in api.get(f"{V1}/offers", headers=w.h).json()["items"] if o["job_id"] == j["id"]]
        if not mine:  # the five best got it first; the hirer asks this worker by hand
            sent = api.post(
                f"{V1}/positions/{j['positions'][0]['id']}/offers", json={"worker_user_id": w.id}, headers=hirer.h
            )
            mine = [{"id": sent.json()["offer_id"]}]
        offers.append(mine[0]["id"])
    assert api.post(f"{V1}/offers/{offers[0]}/accept", headers=w.h).status_code == 200
    second = api.post(f"{V1}/offers/{offers[1]}/accept", headers=w.h)
    assert (second.status_code, second.json()["error"]["code"]) == (409, "ALREADY_ON_A_JOB")
