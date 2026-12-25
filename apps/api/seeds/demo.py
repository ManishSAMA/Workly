"""Demo people for the walkthrough (non-production only): the four plumbers of the report's
Table 5.1 around Sector 14, Gurugram, and one hirer. Every row carries is_demo = true.

Sign in as any of them with the phone numbers below; the OTP is shown on screen in demo mode.
    Hirer  Priya   +91 90000 00010
    Admin  Demo Admin +91 90000 00099 (SUPER_ADMIN: every admin area)
    Rakesh +91 90000 00001   Suresh +91 90000 00002   Amit +91 90000 00003   Vikas +91 90000 00004
Re-running updates the same rows (idempotent).
"""

import json
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import text

from app.core.config import settings
from app.infra.db.engine import create_engine
from app.modules.identity.tokens import hash_phone

KM = 0.009  # ≈ 1 km of latitude
CENTRE = (28.4706, 77.0435)  # Sector 14, Gurugram
SCHEDULE_ALL_DAY = {d: [["00:00", "23:59"]] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}

# name, phone, km north of the centre, skills, years, smoothed rating, reviews, avg, expects ₹/day, negotiable, now
WORKERS = [
    ("Rakesh", "+919000000001", 1.4, ["pipe_repair", "leak_fixing"], 8, 4.75, 20, 4.81, 750, True, True),
    ("Suresh", "+919000000002", 2.1, ["pipe_repair", "leak_fixing"], 5, 4.49, 12, 4.71, 800, True, True),
    ("Amit", "+919000000003", 3.2, ["pipe_repair", "leak_fixing"], 12, 4.85, 30, 4.88, 896, False, False),
    ("Vikas", "+919000000004", 0.8, [], 3, 4.29, 2, 5.0, 700, True, True),
]
HIRER = ("Priya", "+919000000010")
ADMIN = ("Demo Admin", "+919000000099")
# Demo verification states, so profiles show a badge and the admin queue is not empty.
VERIFICATIONS = [("+919000000001", "IDENTITY", "VERIFIED"), ("+919000000002", "SKILL", "PENDING")]


async def _user(conn, name: str, phone: str, cap: str | None) -> uuid.UUID:
    row = await conn.execute(
        text(
            "INSERT INTO users (id, phone_e164, phone_hash, display_name, phone_verified_at, is_demo) "
            "VALUES (:id, :p, :h, :n, now(), true) ON CONFLICT (phone_hash) DO UPDATE SET display_name = EXCLUDED.display_name "
            "RETURNING id"
        ),
        {"id": uuid.uuid4(), "p": phone, "h": hash_phone(phone), "n": name},
    )
    user_id = row.scalar_one()
    # Real accounts get this record from the sign-in code.
    await conn.execute(
        text(
            "INSERT INTO verification_records (id, subject_user_id, kind, status, evidence_type, is_mock, decided_at) "
            "VALUES (:id, :u, 'PHONE', 'VERIFIED', 'OTP', false, now()) ON CONFLICT (subject_user_id, kind) DO NOTHING"
        ),
        {"id": uuid.uuid4(), "u": user_id},
    )
    if cap is None:
        return user_id
    await conn.execute(
        text("INSERT INTO user_capabilities (user_id, capability) VALUES (:u, :c) ON CONFLICT DO NOTHING"),
        {"u": user_id, "c": cap},
    )
    return user_id


async def run() -> None:
    if settings.is_production:
        raise SystemExit("refusing to load demo data in production")
    engine = create_engine()
    async with engine.begin() as conn:
        locality = (
            await conn.execute(text("SELECT id FROM localities WHERE name_en = 'Sector 14, Gurugram'"))
        ).scalar_one_or_none()
        if locality is None:
            raise SystemExit("run `python -m seeds catalog` first")

        hirer = await _user(conn, *HIRER, "DEMAND")
        await conn.execute(
            text(
                "INSERT INTO demand_profiles (id, user_id, display_name, locality_id) VALUES (:id, :u, :n, :l) "
                "ON CONFLICT (user_id) DO NOTHING"
            ),
            {"id": uuid.uuid4(), "u": hirer, "n": HIRER[0], "l": locality},
        )

        now = datetime.now(UTC)
        for name, phone, km, skills, years, smooth, n, avg, rupees, neg, avail_now in WORKERS:
            user_id = await _user(conn, name, phone, "WORKER")
            lat, lng = CENTRE[0] + km * KM, CENTRE[1]
            worker_id = (
                await conn.execute(
                    text(
                        "INSERT INTO worker_profiles (id, user_id, display_name, locality_id, base_location, "
                        "display_location, location_precision, service_radius_km, publication_state, published_at) "
                        "VALUES (:id, :u, :n, :l, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, "
                        "ST_SnapToGrid(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326), 0.005)::geography, 'DEVICE', 15, "
                        "'PUBLISHED', now()) ON CONFLICT (user_id) DO UPDATE SET publication_state = 'PUBLISHED' "
                        "RETURNING id"
                    ),
                    {"id": uuid.uuid4(), "u": user_id, "n": name, "l": locality, "lat": lat, "lng": lng},
                )
            ).scalar_one()
            await conn.execute(text("DELETE FROM worker_trades WHERE worker_id = :w"), {"w": worker_id})
            await conn.execute(
                text(
                    "INSERT INTO worker_trades (worker_id, trade_code, is_primary, experience_years, expected_daily_paise, "
                    "wage_negotiable) VALUES (:w, 'plumber', true, :y, :pay, :neg)"
                ),
                {"w": worker_id, "y": years, "pay": rupees * 100, "neg": neg},
            )
            await conn.execute(text("DELETE FROM worker_skills WHERE worker_id = :w"), {"w": worker_id})
            for code in skills:
                await conn.execute(
                    text("INSERT INTO worker_skills (worker_id, skill_code) VALUES (:w, :c)"),
                    {"w": worker_id, "c": code},
                )
            # Amit is "available soon" through his schedule; the others are available now for 12 hours.
            await conn.execute(
                text(
                    "INSERT INTO worker_availability (worker_id, available_now_until, weekly_schedule) "
                    "VALUES (:w, :until, CAST(:ws AS jsonb)) ON CONFLICT (worker_id) DO UPDATE SET "
                    "available_now_until = EXCLUDED.available_now_until, weekly_schedule = EXCLUDED.weekly_schedule"
                ),
                {
                    "w": worker_id,
                    "until": now + timedelta(hours=12) if avail_now else None,
                    "ws": json.dumps({} if avail_now else SCHEDULE_ALL_DAY),
                },
            )
            await conn.execute(
                text(
                    "INSERT INTO reputation_aggregates (user_id, as_role, published_review_count, average_score, "
                    "smoothed_score, refreshed_at) VALUES (:u, 'WORKER', :n, :avg, :s, now()) "
                    "ON CONFLICT (user_id, as_role) DO UPDATE SET published_review_count = EXCLUDED.published_review_count, "
                    "average_score = EXCLUDED.average_score, smoothed_score = EXCLUDED.smoothed_score"
                ),
                {"u": user_id, "n": n, "avg": avg, "s": smooth},
            )
        admin_id = await _user(conn, *ADMIN, None)
        await grant_super_admin(conn, admin_id)
        for phone, kind, status in VERIFICATIONS:
            await conn.execute(
                text(
                    "INSERT INTO verification_records (id, subject_user_id, kind, status, evidence_type, is_mock, "
                    "decision_reason, decided_at) SELECT :id, u.id, :k, :st, 'MOCK_SEED', true, 'Demo data', "
                    "CASE WHEN :st = 'VERIFIED' THEN now() END FROM users u WHERE u.phone_hash = :h "
                    "ON CONFLICT (subject_user_id, kind) DO UPDATE SET status = EXCLUDED.status, "
                    "decided_at = EXCLUDED.decided_at, updated_at = now()"
                ),
                {"id": uuid.uuid4(), "k": kind, "st": status, "h": hash_phone(phone)},
            )
    await engine.dispose()
    print("demo seeded: hirer Priya +919000000010, plumbers +919000000001..04, admin +919000000099")


async def grant_super_admin(conn, user_id: uuid.UUID) -> None:
    """Bootstrap grant (granted_by NULL is allowed only for this, SAD §19.15). Idempotent."""
    await conn.execute(
        text(
            "INSERT INTO admin_role_grants (id, user_id, role, reason) VALUES (:id, :u, 'SUPER_ADMIN', "
            "'Bootstrap from the seeds CLI') ON CONFLICT DO NOTHING"
        ),
        {"id": uuid.uuid4(), "u": user_id},
    )


async def make_admin(phone: str) -> None:
    """`python -m seeds admin +91XXXXXXXXXX`: make an existing user SUPER_ADMIN (any environment)."""
    engine = create_engine()
    async with engine.begin() as conn:
        user_id = (
            await conn.execute(text("SELECT id FROM users WHERE phone_hash = :h"), {"h": hash_phone(phone)})
        ).scalar_one_or_none()
        if user_id is None:
            raise SystemExit("no user with that phone: sign in once first")
        await grant_super_admin(conn, user_id)
    await engine.dispose()
    print("SUPER_ADMIN granted")
