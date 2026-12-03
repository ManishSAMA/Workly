"""Terms consent, demo verification and the admin panel API, end to end against the database.

1. A new account must accept the Terms: /me lists TERMS_PRIVACY as pending until POST /privacy/consents.
2. Demo verification: start -> PENDING (again -> 409) -> an admin approves -> VERIFIED, with an
   in-app notification and an audit row.
3. Admin guard: a normal user gets 403; suspension signs the user out and blocks /me; reinstate.
"""

import asyncio

from fastapi.testclient import TestClient

from seeds.demo import make_admin
from tests.api.auth_helpers import bearer, sign_in
from tests.conftest import random_phone, requires_db

pytestmark = requires_db
V1 = "/api/v1"


def _user(api: TestClient) -> tuple[dict, str, str]:
    phone = random_phone()
    body = sign_in(api, phone)
    return bearer(body["access_token"]), body["user"]["id"], phone


def _admin(api: TestClient) -> dict:
    _, _, phone = _user(api)
    asyncio.run(make_admin(phone))
    return bearer(sign_in(api, phone)["access_token"])


def test_terms_consent_clears_pending(api: TestClient) -> None:
    h, _, _ = _user(api)
    assert api.get(f"{V1}/me", headers=h).json()["pending_consents"] == ["TERMS_PRIVACY"]
    res = api.post(f"{V1}/privacy/consents", json={"purpose": "TERMS_PRIVACY"}, headers=h)
    assert res.status_code == 201, res.text
    assert res.json()["pending"] == []
    assert api.get(f"{V1}/me", headers=h).json()["pending_consents"] == []
    withdraw = api.post(f"{V1}/privacy/consents", json={"purpose": "TERMS_PRIVACY", "action": "WITHDRAW"}, headers=h)
    assert withdraw.status_code == 422


def test_demo_verification_reviewed_by_admin(api: TestClient) -> None:
    h, uid, _ = _user(api)
    kinds = {v["kind"]: v["status"] for v in api.get(f"{V1}/me/verifications", headers=h).json()["items"]}
    assert kinds == {"PHONE": "VERIFIED", "IDENTITY": "NOT_STARTED", "ADDRESS": "NOT_STARTED", "SKILL": "NOT_STARTED"}

    assert api.post(f"{V1}/verification/IDENTITY/start", json={"consent": False}, headers=h).status_code == 422
    started = api.post(f"{V1}/verification/IDENTITY/start", json={"consent": True, "note": "Aadhaar demo"}, headers=h)
    assert started.status_code == 201, started.text
    assert api.post(f"{V1}/verification/IDENTITY/start", json={"consent": True}, headers=h).status_code == 409

    admin = _admin(api)
    queue = api.get(f"{V1}/admin/verification", headers=admin).json()["items"]
    rec = next(r for r in queue if r["subject_user_id"] == uid)
    assert rec["kind"] == "IDENTITY" and rec["is_mock"] and rec["note"] == "Aadhaar demo"
    bad = api.post(
        f"{V1}/admin/verification/{rec['id']}/decide", json={"decision": "VERIFIED", "reason": "x"}, headers=admin
    )
    assert bad.status_code == 422  # a reason is required (ADM-010)
    ok = api.post(
        f"{V1}/admin/verification/{rec['id']}/decide",
        json={"decision": "VERIFIED", "reason": "Demo documents look fine"},
        headers=admin,
    )
    assert ok.status_code == 200, ok.text

    mine = {v["kind"]: v["status"] for v in api.get(f"{V1}/me/verifications", headers=h).json()["items"]}
    assert mine["IDENTITY"] == "VERIFIED"
    kinds = {n["kind"] for n in api.get(f"{V1}/notifications", headers=h).json()["items"]}
    assert "VERIFICATION_DECIDED" in kinds
    actions = [a["action"] for a in api.get(f"{V1}/admin/audit", headers=admin).json()["items"]]
    assert "verification.verified" in actions


def test_admin_guard_and_suspension(api: TestClient) -> None:
    h, uid, _ = _user(api)
    assert api.get(f"{V1}/admin/me", headers=h).status_code == 403
    admin = _admin(api)
    assert "SUPER_ADMIN" in api.get(f"{V1}/admin/me", headers=admin).json()["roles"]
    overview = api.get(f"{V1}/admin/metrics/overview", headers=admin).json()
    assert overview["users"] >= 2

    found = api.get(f"{V1}/admin/users", params={"status": "ACTIVE"}, headers=admin).json()["items"]
    assert any(u["id"] == uid for u in found)
    assert (
        api.post(f"{V1}/admin/users/{uid}/suspend", json={"reason": "Test suspension"}, headers=admin).status_code
        == 200
    )
    assert api.get(f"{V1}/me", headers=h).status_code == 401  # suspension revoked every session
    detail = api.get(f"{V1}/admin/users/{uid}", headers=admin).json()
    assert detail["status"] == "SUSPENDED" and detail["audit"][0]["action"] == "user.suspend"
    again = api.post(f"{V1}/admin/users/{uid}/suspend", json={"reason": "Test suspension"}, headers=admin)
    assert again.status_code == 409
    assert (
        api.post(f"{V1}/admin/users/{uid}/reinstate", json={"reason": "Test is over"}, headers=admin).status_code == 200
    )
    assert api.get(f"{V1}/admin/jobs", headers=admin).status_code == 200
