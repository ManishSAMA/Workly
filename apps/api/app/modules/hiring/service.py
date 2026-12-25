"""Use cases for hiring: instant dispatch, offers, applications and assignments (API §18).

Mobile MVP additions (2026-12-04):
- every CONFIRMED assignment gets a 6-digit start_code + qr_token (client shows them, the worker
  scans/types them at the door to start the job);
- on-duty workers can claim an OPEN INSTANT job directly from the nearby feed (origin DIRECT);
- completion is two steps: the worker submits after-photo + note + offline-payment confirmation
  (COMPLETION_PENDING), then the client verifies (COMPLETED).

Three ways a worker gets hired, all ending in one CONFIRMED assignment:
  1. Instant dispatch  (INSTANT jobs): publish sends offers to the 5 best-ranked workers at once;
                       the FIRST to accept is hired, the other offers are cancelled (ADR-018).
  2. Pick from list    (any job): the hirer opens the ranked candidate list and sends an offer
                       to the worker they choose; the worker accepts or declines.
  3. Application       (PROJECT / EMPLOYMENT): the worker applies from the job feed and the
                       hirer selects the application.

Race safety: every hire locks the position row (SELECT ... FOR UPDATE) before it checks
`filled_count < openings`, so two workers who accept in the same millisecond are served one
after the other and the second gets 409 POSITION_ALREADY_FILLED. The table's CHECK
(filled_count <= openings) is the last line of defence (HIRE-007).

Assignment life: CONFIRMED -> IN_PROGRESS -> COMPLETION_PENDING -> COMPLETED, or -> CANCELLED before
the work is handed in. Accepting an offer confirms the assignment directly (there is no
PENDING_CONFIRMATION step). Offers expire when read, and hiring/lifecycle.py sweeps up the rest:
expired offers and jobs, and finished work the hirer never confirmed.
"""

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.ids import new_id
from app.core.ratelimit import enforce
from app.core.security import constant_time_equals, sha256
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.matching import public as matching_public
from app.modules.notifications import public as notify
from app.modules.realtime import public as realtime
from app.modules.reviews import public as reviews_public
from app.modules.safety import public as safety_public

type SM = async_sessionmaker[AsyncSession]

LIVE = ("CONFIRMED", "IN_PROGRESS")  # work not handed in yet
OFFER_TTL_SCHEDULED = timedelta(hours=48)  # offers for PROJECT / EMPLOYMENT jobs
START_CODE_LEN = 6


def new_start_code() -> str:
    """The 6-digit code the client shows the worker at the door."""
    return f"{secrets.randbelow(1_000_000):06d}"


def new_qr_token() -> str:
    """Opaque token encoded in the client's QR (uuid + randomness; unguessable)."""
    return f"{uuid.uuid4().hex}{secrets.token_hex(8)}"


def _window() -> timedelta:
    return timedelta(minutes=settings.instant_response_window_min)


# ============================================================ shared helpers


async def _event(
    s: AsyncSession,
    assignment_id: uuid.UUID,
    actor: uuid.UUID | None,
    kind: str,
    from_status: str | None,
    to_status: str,
    reason: str | None = None,
) -> None:
    """Append one row to the assignment history (HIRE-014)."""
    await execute(
        s,
        "INSERT INTO assignment_events (id, assignment_id, actor_id, actor_kind, from_status, to_status, reason_code) "
        "VALUES (:id, :a, :actor, :kind, :f, :t, :r)",
        id=new_id(),
        a=assignment_id,
        actor=actor,
        kind=kind,
        f=from_status,
        t=to_status,
        r=reason,
    )


async def _refresh_fill_state(s: AsyncSession, position_id: uuid.UUID, job_id: uuid.UUID) -> None:
    """Recompute position and job status from filled_count (call after every hire or cancel)."""
    await execute(
        s,
        "UPDATE job_positions SET status = CASE WHEN filled_count >= openings THEN 'FILLED' "
        "WHEN filled_count > 0 THEN 'PARTIALLY_FILLED' ELSE 'OPEN' END, version = version + 1, updated_at = now() "
        "WHERE id = :p AND status <> 'CLOSED'",
        p=position_id,
    )
    await execute(
        s,
        "UPDATE jobs j SET status = CASE WHEN x.is_full THEN 'FILLED' "
        "  WHEN x.any_filled THEN 'PARTIALLY_FILLED' ELSE 'OPEN' END, "
        # A full job that reopens (someone cancelled) goes to "pick from the list", and gets time to be
        # filled again: its first deadline may already have passed.
        "dispatch_status = CASE WHEN j.demand_type <> 'INSTANT' THEN NULL WHEN x.is_full THEN 'FILLED' "
        "  WHEN j.dispatch_status = 'FILLED' THEN 'FALLBACK' ELSE j.dispatch_status END, "
        "expires_at = CASE WHEN j.status = 'FILLED' AND NOT x.is_full THEN GREATEST(j.expires_at, now() + "
        "  CASE WHEN j.demand_type = 'INSTANT' THEN CAST(:instant_ttl AS interval) ELSE interval '3 days' END) "
        "  ELSE j.expires_at END, "
        "version = version + 1, updated_at = now() "
        "FROM (SELECT bool_and(p.status IN ('FILLED','CLOSED')) AS is_full, bool_or(p.filled_count > 0) AS any_filled "
        "      FROM job_positions p WHERE p.job_id = :j) x "
        "WHERE j.id = :j AND j.status IN ('OPEN','PARTIALLY_FILLED','FILLED')",
        j=job_id,
        instant_ttl=timedelta(minutes=settings.instant_job_ttl_min),
    )


async def _hire(
    s: AsyncSession,
    *,
    position_id: uuid.UUID,
    worker_id: uuid.UUID,
    origin: str,
    offer_id: uuid.UUID | None = None,
    application_id: uuid.UUID | None = None,
    actor_kind: str = "WORKER",
    actor_id: uuid.UUID | None = None,
) -> dict:
    """Create a CONFIRMED assignment if the position still has room. Caller holds the transaction.

    Returns assignment_id, job_id, owner_id, title, trade_code, display lat/lng and the start
    handshake values (start_code, qr_token) - the client projection only; never show them to workers.
    """
    pos = await fetch_one(
        s,
        "SELECT p.*, j.owner_id, j.status AS job_status, j.current_revision_id, j.title, j.demand_type, "
        "j.expires_at <= now() AS job_expired, "
        "ST_Y(j.display_location::geometry) AS job_lat, ST_X(j.display_location::geometry) AS job_lng "
        "FROM job_positions p JOIN jobs j ON j.id = p.job_id WHERE p.id = :p FOR UPDATE OF p",
        p=position_id,
    )
    if pos is None:
        raise NotFound("NOT_FOUND")
    if pos["job_status"] not in ("OPEN", "PARTIALLY_FILLED") or pos["filled_count"] >= pos["openings"]:
        raise Conflict("POSITION_ALREADY_FILLED")
    if pos["job_expired"]:
        raise Conflict("JOB_EXPIRED")
    if await safety_public.is_blocked_between(s, worker_id, pos["owner_id"]):
        raise Conflict("USER_UNAVAILABLE")  # says nothing about who blocked whom
    if await fetch_one(
        s,
        "SELECT 1 FROM assignments WHERE position_id = :p AND worker_user_id = :w AND status <> 'CANCELLED'",
        p=position_id,
        w=worker_id,
    ):
        raise Conflict("ALREADY_HIRED")
    assignment_id = new_id()
    start_code = new_start_code()
    qr_token = new_qr_token()
    await execute(
        s,
        "INSERT INTO assignments (id, position_id, job_id, terms_revision_id, worker_user_id, demand_user_id, origin, "
        "application_id, offer_id, status, start_code_hash, start_code_plain, qr_token) "
        "VALUES (:id, :p, :j, :rev, :w, :d, :o, :app, :off, 'CONFIRMED', :code_hash, :code, :qr)",
        id=assignment_id,
        p=position_id,
        j=pos["job_id"],
        rev=pos["current_revision_id"],
        w=worker_id,
        d=pos["owner_id"],
        o=origin,
        app=application_id,
        off=offer_id,
        code_hash=sha256(start_code),
        code=start_code,
        qr=qr_token,
    )
    await _event(s, assignment_id, actor_id, actor_kind, None, "CONFIRMED")
    await execute(s, "UPDATE job_positions SET filled_count = filled_count + 1 WHERE id = :p", p=position_id)
    await _refresh_fill_state(s, position_id, pos["job_id"])

    if pos["filled_count"] + 1 >= pos["openings"]:
        # Position full: every other open offer for it ends now; tell those workers.
        losers = await fetch_all(
            s,
            "UPDATE offers SET status = 'CANCELLED', cancel_reason = 'FILLED', responded_at = now() "
            "WHERE position_id = :p AND status = 'SENT' RETURNING worker_user_id, job_id",
            p=position_id,
        )
        for o in losers:
            if o["worker_user_id"] == worker_id:
                continue  # the winner's own offer; accept_offer marks it ACCEPTED next
            await notify.notify(
                s,
                o["worker_user_id"],
                "OFFER_FILLED",
                f"'{pos['title']}' was filled by someone else",
                job_id=o["job_id"],
            )
        await execute(
            s,
            "UPDATE dispatch_rounds SET status = 'FILLED' WHERE job_id = :j AND status = 'ACTIVE' "
            "AND NOT EXISTS (SELECT 1 FROM job_positions WHERE job_id = :j AND status <> 'FILLED')",
            j=pos["job_id"],
        )
    return {
        "assignment_id": assignment_id,
        "job_id": pos["job_id"],
        "owner_id": pos["owner_id"],
        "title": pos["title"],
        "trade_code": pos["trade_code"],
        "job_lat": pos["job_lat"],
        "job_lng": pos["job_lng"],
        "start_code": start_code,
        "qr_token": qr_token,
    }


async def _expire_stale_offers(s: AsyncSession, job_id: uuid.UUID) -> None:
    """Lazy expiry: SENT offers past their deadline become EXPIRED; an INSTANT job whose offers
    all ended without a hire falls back to "pick from the ranked list" (dispatch_status FALLBACK)."""
    await execute(
        s,
        "UPDATE offers SET status = 'EXPIRED' WHERE job_id = :j AND status = 'SENT' AND expires_at <= now()",
        j=job_id,
    )
    fell_back = await fetch_one(
        s,
        "UPDATE jobs SET dispatch_status = 'FALLBACK' WHERE id = :j AND demand_type = 'INSTANT' "
        "AND dispatch_status = 'ACTIVE' AND status IN ('OPEN','PARTIALLY_FILLED') "
        "AND NOT EXISTS (SELECT 1 FROM offers WHERE job_id = :j AND status = 'SENT') RETURNING owner_id, title",
        j=job_id,
    )
    if fell_back:
        await execute(
            s, "UPDATE dispatch_rounds SET status = 'TIMED_OUT' WHERE job_id = :j AND status = 'ACTIVE'", j=job_id
        )
        await notify.notify(
            s,
            fell_back["owner_id"],
            "DISPATCH_FALLBACK",
            "No one accepted yet. Pick a worker from the ranked list.",
            job_id=job_id,
        )


# ============================================================ instant dispatch


async def start_instant_dispatch(s: AsyncSession, job_id: uuid.UUID) -> dict:
    """Send offers to the top `INSTANT_DISPATCH_BATCH` (5) ranked workers of every position."""
    job = await fetch_one(s, "SELECT id, title, search_radius_km FROM jobs WHERE id = :j", j=job_id)
    expires = datetime.now(UTC) + _window()
    round_id = new_id()
    await execute(
        s,
        "INSERT INTO dispatch_rounds (id, job_id, round_no, radius_km, expires_at) VALUES (:id, :j, 1, :r, :e)",
        id=round_id,
        j=job_id,
        r=job["search_radius_km"],
        e=expires,
    )
    sent = []
    for pos in await fetch_all(s, "SELECT id FROM job_positions WHERE job_id = :j", j=job_id):
        for cand in await matching_public.rank_candidates(s, pos["id"], limit=settings.instant_dispatch_batch):
            offer_id = new_id()
            await execute(
                s,
                "INSERT INTO offers (id, position_id, job_id, worker_user_id, dispatch_round_id, expires_at) "
                "VALUES (:id, :p, :j, :w, :r, :e)",
                id=offer_id,
                p=pos["id"],
                j=job_id,
                w=cand["user_id"],
                r=round_id,
                e=expires,
            )
            await notify.notify(
                s,
                cand["user_id"],
                "OFFER_RECEIVED",
                f"New job near you: {job['title']}",
                f"First to accept gets the job. Answer within {settings.instant_response_window_min} min.",
                offer_id=offer_id,
                job_id=job_id,
            )
            sent.append(
                {"offer_id": offer_id, "worker_user_id": cand["user_id"], "rank": cand["rank"], "score": cand["score"]}
            )
    if not sent:
        await execute(s, "UPDATE dispatch_rounds SET status = 'TIMED_OUT' WHERE id = :r", r=round_id)
        await execute(s, "UPDATE jobs SET dispatch_status = 'FALLBACK' WHERE id = :j", j=job_id)
    return {"round_id": round_id, "expires_at": expires, "offers": sent, "status": "ACTIVE" if sent else "FALLBACK"}


async def dispatch_status(sm: SM, owner_id: uuid.UUID, job_id: uuid.UUID) -> dict:
    """What happened to an instant job's offers (API §16.9), for the hirer's waiting screen."""
    async with sm() as s, s.begin():
        job = await fetch_one(s, "SELECT id, owner_id, status, dispatch_status FROM jobs WHERE id = :j", j=job_id)
        if job is None or job["owner_id"] != owner_id:
            raise NotFound("NOT_FOUND")
        await _expire_stale_offers(s, job_id)
        job = await fetch_one(s, "SELECT status, dispatch_status FROM jobs WHERE id = :j", j=job_id)
        offers = await fetch_all(
            s,
            "SELECT o.id, o.position_id, o.worker_user_id, wp.display_name, o.status, o.expires_at, o.responded_at, "
            "o.dispatch_round_id IS NOT NULL AS via_dispatch FROM offers o "
            "LEFT JOIN worker_profiles wp ON wp.user_id = o.worker_user_id WHERE o.job_id = :j ORDER BY o.created_at",
            j=job_id,
        )
        hired = await fetch_all(
            s,
            "SELECT a.id AS assignment_id, a.worker_user_id, wp.display_name, a.status FROM assignments a "
            "LEFT JOIN worker_profiles wp ON wp.user_id = a.worker_user_id WHERE a.job_id = :j AND a.status <> 'CANCELLED'",
            j=job_id,
        )
    return {"job_status": job["status"], "dispatch_status": job["dispatch_status"], "offers": offers, "hired": hired}


# ============================================================ offers


async def send_offer(sm: SM, owner_id: uuid.UUID, position_id: uuid.UUID, worker_id: uuid.UUID) -> dict:
    """The hirer picks a worker from the ranked list and offers them the position (API §18.7)."""
    async with sm() as s, s.begin():
        pos = await fetch_one(
            s,
            "SELECT p.id, p.job_id, p.status, j.owner_id, j.status AS job_status, j.demand_type, j.title, "
            "j.expires_at <= now() AS job_expired "
            "FROM job_positions p JOIN jobs j ON j.id = p.job_id WHERE p.id = :p",
            p=position_id,
        )
        if pos is None or pos["owner_id"] != owner_id:
            raise NotFound("NOT_FOUND")
        if pos["job_status"] not in ("OPEN", "PARTIALLY_FILLED") or pos["status"] not in ("OPEN", "PARTIALLY_FILLED"):
            raise Conflict("POSITION_NOT_OPEN")
        if pos["job_expired"]:
            raise Conflict("JOB_EXPIRED")
        if worker_id == owner_id:
            raise ValidationFailed("VALIDATION_FAILED", fields={"worker_user_id": "SELF"})
        published = await fetch_one(
            s,
            "SELECT 1 FROM worker_profiles wp JOIN users u ON u.id = wp.user_id AND u.status = 'ACTIVE' "
            "WHERE wp.user_id = :w AND wp.publication_state = 'PUBLISHED'",
            w=worker_id,
        )
        if published is None or await safety_public.is_blocked_between(s, owner_id, worker_id):
            raise ValidationFailed("VALIDATION_FAILED", fields={"worker_user_id": "NOT_AVAILABLE"})
        await _expire_stale_offers(s, pos["job_id"])
        if await fetch_one(
            s,
            "SELECT 1 FROM offers WHERE position_id = :p AND worker_user_id = :w AND status = 'SENT'",
            p=position_id,
            w=worker_id,
        ):
            raise Conflict("OFFER_ALREADY_SENT")
        expires = datetime.now(UTC) + (_window() if pos["demand_type"] == "INSTANT" else OFFER_TTL_SCHEDULED)
        offer_id = new_id()
        await execute(
            s,
            "INSERT INTO offers (id, position_id, job_id, worker_user_id, sent_by, expires_at) "
            "VALUES (:id, :p, :j, :w, :by, :e)",
            id=offer_id,
            p=position_id,
            j=pos["job_id"],
            w=worker_id,
            by=owner_id,
            e=expires,
        )
        if pos["demand_type"] == "INSTANT":
            await execute(
                s,
                "UPDATE jobs SET dispatch_status = 'ACTIVE' WHERE id = :j AND dispatch_status = 'FALLBACK'",
                j=pos["job_id"],
            )
        await notify.notify(
            s,
            worker_id,
            "OFFER_RECEIVED",
            f"You have a job offer: {pos['title']}",
            offer_id=offer_id,
            job_id=pos["job_id"],
        )
    return {"offer_id": offer_id, "status": "SENT", "expires_at": expires}


async def list_my_offers(sm: SM, worker_id: uuid.UUID) -> list[dict]:
    """The worker's offers, newest first, with the job terms they would accept."""
    async with sm() as s, s.begin():
        await execute(
            s,
            "UPDATE offers SET status = 'EXPIRED' WHERE worker_user_id = :w AND status = 'SENT' "
            "AND expires_at <= now()",
            w=worker_id,
        )
        return await fetch_all(
            s,
            "SELECT o.id, o.status, o.expires_at, o.created_at, o.dispatch_round_id IS NOT NULL AS via_dispatch, "
            "j.id AS job_id, j.title, j.demand_type, j.start_at, j.arrive_within_min, l.name_en AS locality_name, "
            "ROUND((ST_Distance(wp.base_location, j.location) / 1000.0)::numeric, 1) AS distance_km, "
            "p.trade_code, p.pay_paise, p.pay_unit, dp.display_name AS hirer_name "
            "FROM offers o JOIN jobs j ON j.id = o.job_id JOIN job_positions p ON p.id = o.position_id "
            "JOIN localities l ON l.id = j.locality_id "
            "LEFT JOIN worker_profiles wp ON wp.user_id = o.worker_user_id "
            "LEFT JOIN demand_profiles dp ON dp.user_id = j.owner_id "
            "WHERE o.worker_user_id = :w ORDER BY o.created_at DESC LIMIT 50",
            w=worker_id,
        )


async def _require_free(s: AsyncSession, worker_id: uuid.UUID) -> None:
    """409 ALREADY_ON_A_JOB while the worker has an instant job: "right now" jobs are done one at a
    time. Locks the worker's row, so two taps at the same moment cannot both pass."""
    await fetch_one(s, "SELECT 1 FROM worker_profiles WHERE user_id = :w FOR UPDATE", w=worker_id)
    if await fetch_one(
        s,
        "SELECT 1 FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.worker_user_id = :w "
        "AND a.status IN ('CONFIRMED','IN_PROGRESS') AND j.demand_type = 'INSTANT' LIMIT 1",
        w=worker_id,
    ):
        raise Conflict("ALREADY_ON_A_JOB")


async def respond_to_offer(sm: SM, worker_id: uuid.UUID, offer_id: uuid.UUID, accept: bool) -> dict:
    """Accept (first acceptance wins the position) or decline an offer (API §18.10–18.11)."""
    async with sm() as s, s.begin():
        offer = await fetch_one(
            s, "SELECT * FROM offers WHERE id = :id AND worker_user_id = :w FOR UPDATE", id=offer_id, w=worker_id
        )
        if offer is None:
            raise NotFound("NOT_FOUND")
        if offer["status"] == "SENT" and offer["expires_at"] <= datetime.now(UTC):
            await execute(s, "UPDATE offers SET status = 'EXPIRED' WHERE id = :id", id=offer_id)
            raise Conflict("OFFER_EXPIRED")
        if offer["status"] != "SENT":
            raise Conflict(
                "OFFER_FILLED" if offer["cancel_reason"] == "FILLED" else "OFFER_NOT_OPEN",
                fields={"status": offer["status"]},
            )
        if not accept:
            await execute(s, "UPDATE offers SET status = 'DECLINED', responded_at = now() WHERE id = :id", id=offer_id)
            await _expire_stale_offers(s, offer["job_id"])  # last decline may trigger the fallback
            return {"offer_id": offer_id, "status": "DECLINED"}
        if await fetch_one(s, "SELECT 1 FROM jobs WHERE id = :j AND demand_type = 'INSTANT'", j=offer["job_id"]):
            await _require_free(s, worker_id)
        # A worker who loses the race usually finds the offer already CANCELLED/FILLED above: the
        # winner's _hire() cancels it while holding the row lock this SELECT ... FOR UPDATE waits on.
        hired = await _hire(
            s,
            position_id=offer["position_id"],
            worker_id=worker_id,
            offer_id=offer_id,
            actor_id=worker_id,
            origin="DISPATCH" if offer["dispatch_round_id"] else "OFFER",
        )
        await execute(s, "UPDATE offers SET status = 'ACCEPTED', responded_at = now() WHERE id = :id", id=offer_id)
        name = await fetch_one(s, "SELECT display_name FROM worker_profiles WHERE user_id = :w", w=worker_id)
        await notify.notify(
            s,
            hired["owner_id"],
            "OFFER_ACCEPTED",
            f"{name['display_name'] if name else 'A worker'} accepted '{hired['title']}'",
            assignment_id=hired["assignment_id"],
            job_id=hired["job_id"],
        )
    await _broadcast_confirmed(hired, worker_id)
    return {"offer_id": offer_id, "status": "ACCEPTED", "assignment_id": hired["assignment_id"]}


# ============================================================ applications


async def apply(sm: SM, worker_id: uuid.UUID, position_id: uuid.UUID, message: str | None) -> dict:
    """A worker applies to a PROJECT / EMPLOYMENT position from the job feed (API §18.1)."""
    async with sm() as s, s.begin():
        pos = await fetch_one(
            s,
            "SELECT p.id, p.job_id, p.status, j.owner_id, j.status AS job_status, j.demand_type, j.title, "
            "j.expires_at <= now() AS job_expired "
            "FROM job_positions p JOIN jobs j ON j.id = p.job_id WHERE p.id = :p",
            p=position_id,
        )
        if pos is None or pos["job_status"] not in ("OPEN", "PARTIALLY_FILLED") or pos["job_expired"]:
            raise NotFound("NOT_FOUND")
        if await safety_public.is_blocked_between(s, worker_id, pos["owner_id"]):
            raise NotFound("NOT_FOUND")
        if pos["demand_type"] == "INSTANT":
            raise Conflict("INSTANT_JOBS_USE_OFFERS")
        if pos["owner_id"] == worker_id:
            raise Forbidden("FORBIDDEN")
        if pos["status"] not in ("OPEN", "PARTIALLY_FILLED"):
            raise Conflict("POSITION_ALREADY_FILLED")
        if (
            await fetch_one(
                s, "SELECT 1 FROM worker_profiles WHERE user_id = :w AND publication_state = 'PUBLISHED'", w=worker_id
            )
            is None
        ):
            raise Conflict("PROFILE_NOT_PUBLISHED")
        if await fetch_one(
            s,
            "SELECT 1 FROM applications WHERE position_id = :p AND worker_user_id = :w "
            "AND status IN ('SUBMITTED','SHORTLISTED','SELECTED')",
            p=position_id,
            w=worker_id,
        ):
            raise Conflict("ALREADY_APPLIED")
        # Score at apply time, so the hirer's list is ranked (applications.match_score).
        ranked = await matching_public.rank_candidates(s, position_id, limit=1, only_user_id=worker_id)
        mine = ranked[0] if ranked else None
        app_id = new_id()
        await execute(
            s,
            "INSERT INTO applications (id, position_id, job_id, worker_user_id, message, match_score) "
            "VALUES (:id, :p, :j, :w, :m, :score)",
            id=app_id,
            p=position_id,
            j=pos["job_id"],
            w=worker_id,
            m=message,
            score=mine["score"] if mine else None,
        )
        await notify.notify(
            s,
            pos["owner_id"],
            "APPLICATION_RECEIVED",
            f"New application for '{pos['title']}'",
            job_id=pos["job_id"],
            application_id=app_id,
        )
    return {"application_id": app_id, "status": "SUBMITTED", "match_score": mine["score"] if mine else None}


async def list_applications(sm: SM, owner_id: uuid.UUID, job_id: uuid.UUID) -> list[dict]:
    """Applications to the hirer's job, best match first (API §16.10)."""
    async with sm() as s:
        if await fetch_one(s, "SELECT 1 FROM jobs WHERE id = :j AND owner_id = :o", j=job_id, o=owner_id) is None:
            raise NotFound("NOT_FOUND")
        return await fetch_all(
            s,
            "SELECT a.id, a.position_id, a.worker_user_id, wp.display_name, a.status, a.message, a.match_score, "
            "a.created_at, COALESCE(ra.smoothed_score, 4.0) AS rating FROM applications a "
            "LEFT JOIN worker_profiles wp ON wp.user_id = a.worker_user_id "
            "LEFT JOIN reputation_aggregates ra ON ra.user_id = a.worker_user_id AND ra.as_role = 'WORKER' "
            "WHERE a.job_id = :j ORDER BY a.match_score DESC NULLS LAST, a.created_at",
            j=job_id,
        )


async def select_application(sm: SM, owner_id: uuid.UUID, application_id: uuid.UUID) -> dict:
    """The hirer hires an applicant (API §18.6)."""
    async with sm() as s, s.begin():
        app = await fetch_one(
            s,
            "SELECT a.*, j.owner_id FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.id = :id FOR UPDATE OF a",
            id=application_id,
        )
        if app is None or app["owner_id"] != owner_id:
            raise NotFound("NOT_FOUND")
        if app["status"] not in ("SUBMITTED", "SHORTLISTED"):
            raise Conflict("INVALID_STATE", fields={"status": app["status"]})
        hired = await _hire(
            s,
            position_id=app["position_id"],
            worker_id=app["worker_user_id"],
            origin="APPLICATION",
            application_id=application_id,
            actor_kind="DEMAND",
            actor_id=owner_id,
        )
        await execute(
            s,
            "UPDATE applications SET status = 'SELECTED', version = version + 1, updated_at = now() WHERE id = :id",
            id=application_id,
        )
        await notify.notify(
            s,
            app["worker_user_id"],
            "APPLICATION_SELECTED",
            f"You are hired for '{hired['title']}'",
            assignment_id=hired["assignment_id"],
            job_id=hired["job_id"],
        )
    await _broadcast_confirmed(hired, app["worker_user_id"])
    return {"application_id": application_id, "status": "SELECTED", "assignment_id": hired["assignment_id"]}


# ============================================================ assignments


ASSIGNMENT_SQL = """
SELECT a.id, a.job_id, a.position_id, a.status, a.origin, a.worker_user_id, a.demand_user_id, a.started_at,
       a.completed_at, a.cancel_reason, a.created_at, j.title, j.demand_type, j.start_at, j.address_line,
       l.name_en AS locality_name, p.trade_code, p.pay_paise, p.pay_unit,
       wp.display_name AS worker_name, dp.display_name AS hirer_name
FROM assignments a JOIN jobs j ON j.id = a.job_id JOIN job_positions p ON p.id = a.position_id
JOIN localities l ON l.id = j.locality_id
LEFT JOIN worker_profiles wp ON wp.user_id = a.worker_user_id
LEFT JOIN demand_profiles dp ON dp.user_id = a.demand_user_id
"""


async def list_assignments(sm: SM, user_id: uuid.UUID) -> list[dict]:
    """Every assignment where the caller is the worker or the hirer, newest first."""
    async with sm() as s:
        rows = await fetch_all(
            s,
            ASSIGNMENT_SQL
            + " WHERE a.worker_user_id = :u OR a.demand_user_id = :u ORDER BY a.created_at DESC LIMIT 100",
            u=user_id,
        )
    for r in rows:
        r["my_role"] = "WORKER" if r["worker_user_id"] == user_id else "DEMAND"
        r.pop("address_line")
    return rows


async def get_assignment(sm: SM, user_id: uuid.UUID, assignment_id: uuid.UUID) -> dict:
    """One assignment for one of its two parties. While it is live, it shows the address and the
    other party's phone number, so they can meet (API §18.13, §18.20)."""
    async with sm() as s:
        row = await fetch_one(s, ASSIGNMENT_SQL + " WHERE a.id = :id", id=assignment_id)
        if row is None or user_id not in (row["worker_user_id"], row["demand_user_id"]):
            raise NotFound("NOT_FOUND")
        row["my_role"] = "WORKER" if row["worker_user_id"] == user_id else "DEMAND"
        if row["status"] in (*LIVE, "COMPLETION_PENDING"):  # the client still pays the worker then
            other = row["demand_user_id"] if row["my_role"] == "WORKER" else row["worker_user_id"]
            phone = await fetch_one(s, "SELECT phone_e164 FROM users WHERE id = :u", u=other)
            row["contact_phone"] = phone["phone_e164"] if phone else None
        else:
            row.pop("address_line")
        if row["my_role"] == "DEMAND" and row["status"] == "CONFIRMED":
            # Start handshake: the client shows the 6-digit code / QR to the worker. Worker
            # projections must never receive these (SAD §20.10 style owner-only fields).
            codes = await fetch_one(
                s,
                "SELECT start_code_plain, qr_token FROM assignments WHERE id = :id",
                id=assignment_id,
            )
            row["start_code"] = codes["start_code_plain"] if codes else None
            row["qr_token"] = codes["qr_token"] if codes else None
        if row["my_role"] == "DEMAND":
            await _add_client_view(s, row)
        else:
            await _add_worker_view(s, row)
        row["review"] = await reviews_public.review_state(s, assignment_id, user_id)
    return row


async def _add_client_view(s: AsyncSession, row: dict) -> None:
    """Client-only extras: who the worker is (trade, experience, rating) and the completion proof."""
    from app.modules.media import public as media_public

    worker = await fetch_one(
        s,
        "SELECT t.label_en AS trade_label, wt.experience_years, ra.smoothed_score "
        "FROM trades t LEFT JOIN worker_profiles wp ON wp.user_id = :w "
        "LEFT JOIN worker_trades wt ON wt.worker_id = wp.id AND wt.trade_code = t.code "
        "LEFT JOIN reputation_aggregates ra ON ra.user_id = :w AND ra.as_role = 'WORKER' "
        "WHERE t.code = :t",
        w=row["worker_user_id"],
        t=row["trade_code"],
    )
    row["worker_trade_label"] = worker["trade_label"] if worker else None
    row["worker_experience_years"] = worker["experience_years"] if worker else None
    score = worker["smoothed_score"] if worker else None
    row["worker_rating"] = float(score) if score is not None else 4.0  # the prior (ADR-025)
    dist = await fetch_one(
        s,
        "SELECT ROUND((ST_Distance(wp.base_location, j.location) / 1000.0)::numeric, 1) AS km "
        "FROM worker_profiles wp, jobs j WHERE wp.user_id = :w AND j.id = :j",
        w=row["worker_user_id"],
        j=row["job_id"],
    )
    row["worker_distance_km"] = float(dist["km"]) if dist and dist["km"] is not None else None
    if row["status"] in ("COMPLETION_PENDING", "COMPLETED"):
        proof = await fetch_one(
            s, "SELECT completion_note, after_photo_media_id FROM assignments WHERE id = :id", id=row["id"]
        )
        photo = proof["after_photo_media_id"] if proof else None
        row["completion_note"] = proof["completion_note"] if proof else None
        row["after_photo_url"] = (await media_public.signed_urls(s, [photo])).get(photo) if photo else None


async def _add_worker_view(s: AsyncSession, row: dict) -> None:
    """Worker-only extras: the job details to do the work, and the exact site point to navigate
    while the job is live (the exact address is already shown in those states)."""
    from app.modules.media import public as media_public

    job = await fetch_one(
        s,
        "SELECT r.content->>'description' AS description, j.issue_category, j.checklist, j.before_photo_media_id, "
        "ST_Y(j.location::geometry) AS lat, ST_X(j.location::geometry) AS lng "
        "FROM jobs j LEFT JOIN job_revisions r ON r.id = j.current_revision_id WHERE j.id = :j",
        j=row["job_id"],
    )
    if job is None:
        return
    row["description"] = job["description"]
    row["issue_category"] = job["issue_category"]
    row["checklist"] = job["checklist"]
    photo = job["before_photo_media_id"]
    row["before_photo_url"] = (await media_public.signed_urls(s, [photo])).get(photo) if photo else None
    if row["status"] in (*LIVE, "COMPLETION_PENDING"):
        row["site_lat"], row["site_lng"] = job["lat"], job["lng"]


async def _after_completed(s: AsyncSession, assignment_id: uuid.UUID, job_id: uuid.UUID) -> None:
    """What every completion does, however it was reached: both sides may review, and the job closes
    once it is full and nobody on it is still working or waiting for confirmation."""
    await reviews_public.open_review_rights(s, assignment_id)
    await execute(
        s,
        "UPDATE jobs j SET status = 'COMPLETED', updated_at = now() WHERE j.id = :j AND j.status = 'FILLED' "
        "AND NOT EXISTS (SELECT 1 FROM assignments x WHERE x.job_id = j.id "
        "                AND x.status IN ('CONFIRMED','IN_PROGRESS','COMPLETION_PENDING'))",
        j=job_id,
    )


async def move_assignment(
    sm: SM, user_id: uuid.UUID, assignment_id: uuid.UUID, action: str, reason: str | None = None
) -> dict:
    """complete (hirer only, once the work has started) or cancel (either party, with a reason code).

    Starting has its own function because it needs the start code (start_assignment), and a worker
    hands work in with proof through submit_completion.
    """
    allowed = {
        "complete": (("IN_PROGRESS",), "COMPLETED"),
        "cancel": (LIVE, "CANCELLED"),
    }
    from_states, to_status = allowed[action]
    async with sm() as s, s.begin():
        a = await fetch_one(
            s,
            "SELECT a.*, j.title FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.id = :id FOR UPDATE OF a",
            id=assignment_id,
        )
        if a is None or user_id not in (a["worker_user_id"], a["demand_user_id"]):
            raise NotFound("NOT_FOUND")
        role = "WORKER" if user_id == a["worker_user_id"] else "DEMAND"
        if action == "complete" and role != "DEMAND":
            raise Forbidden("FORBIDDEN")
        if a["status"] not in from_states:
            raise Conflict("INVALID_STATE", fields={"status": a["status"]})
        await execute(
            s,
            "UPDATE assignments SET status = :t, version = version + 1, updated_at = now(), "
            "completed_at = CASE WHEN :t = 'COMPLETED' THEN now() ELSE completed_at END, "
            "completion_initiated_by = CASE WHEN :t = 'COMPLETED' THEN CAST(:u AS uuid) ELSE completion_initiated_by END, "
            "completion_initiated_at = CASE WHEN :t = 'COMPLETED' THEN now() ELSE completion_initiated_at END, "
            "cancelled_by = CASE WHEN :t = 'CANCELLED' THEN CAST(:u AS uuid) ELSE cancelled_by END, "
            "cancel_reason = CASE WHEN :t = 'CANCELLED' THEN :r ELSE cancel_reason END WHERE id = :id",
            t=to_status,
            u=user_id,
            r=reason or "OTHER",
            id=assignment_id,
        )
        await _event(s, assignment_id, user_id, role, a["status"], to_status, reason if action == "cancel" else None)
        other = a["demand_user_id"] if role == "WORKER" else a["worker_user_id"]
        if to_status == "COMPLETED":
            await _after_completed(s, assignment_id, a["job_id"])
            await notify.notify(
                s,
                other,
                "ASSIGNMENT_COMPLETED",
                f"'{a['title']}' is complete. Please leave a review.",
                assignment_id=assignment_id,
            )
            await notify.notify(
                s,
                user_id,
                "REVIEW_REQUESTED",
                f"How did '{a['title']}' go? Leave a review.",
                assignment_id=assignment_id,
            )
        else:
            await execute(
                s,
                "UPDATE job_positions SET filled_count = filled_count - 1 WHERE id = :p AND filled_count > 0",
                p=a["position_id"],
            )
            await _refresh_fill_state(s, a["position_id"], a["job_id"])
            await notify.notify(
                s, other, "ASSIGNMENT_CANCELLED", f"'{a['title']}' was cancelled", assignment_id=assignment_id
            )
    if to_status == "CANCELLED":  # live, after commit: the other phone updates at once
        payload = {"assignment_id": str(assignment_id), "job_id": str(a["job_id"]), "title": a["title"]}
        await realtime.emit_to_user(other, "assignment.cancelled", payload)
    return {"assignment_id": assignment_id, "status": to_status}


async def on_job_cancelled(s: AsyncSession, job_id: uuid.UUID) -> None:
    """End open offers, applications and live assignments of a cancelled job, and tell the workers."""
    await execute(
        s,
        "UPDATE offers SET status = 'CANCELLED', cancel_reason = 'JOB_CANCELLED', responded_at = now() "
        "WHERE job_id = :j AND status = 'SENT'",
        j=job_id,
    )
    await execute(
        s,
        "UPDATE applications SET status = 'EXPIRED', updated_at = now() "
        "WHERE job_id = :j AND status IN ('SUBMITTED','SHORTLISTED')",
        j=job_id,
    )
    await execute(
        s, "UPDATE dispatch_rounds SET status = 'CANCELLED' WHERE job_id = :j AND status = 'ACTIVE'", j=job_id
    )
    live = await fetch_all(
        s,
        "SELECT id, worker_user_id, demand_user_id, status FROM assignments "
        "WHERE job_id = :j AND status IN ('CONFIRMED','IN_PROGRESS') FOR UPDATE",
        j=job_id,
    )
    for a in live:
        await execute(
            s,
            "UPDATE assignments SET status = 'CANCELLED', cancel_reason = 'JOB_CANCELLED', cancelled_by = :by, "
            "updated_at = now(), version = version + 1 WHERE id = :id",
            by=a["demand_user_id"],
            id=a["id"],
        )
        await _event(s, a["id"], a["demand_user_id"], "DEMAND", a["status"], "CANCELLED", "JOB_CANCELLED")
        await notify.notify(
            s, a["worker_user_id"], "ASSIGNMENT_CANCELLED", "The hirer cancelled the job", assignment_id=a["id"]
        )


# ============================================================ mobile MVP: direct accept + handshake


async def _broadcast_confirmed(hired: dict, worker_id: uuid.UUID) -> None:
    """Post-commit pushes for a fresh CONFIRMED assignment."""
    base = {
        "assignment_id": str(hired["assignment_id"]),
        "job_id": str(hired["job_id"]),
        "title": hired["title"],
        "trade_code": hired["trade_code"],
    }
    # The worker's projection carries no start secrets; the client's does.
    await realtime.emit_to_user(worker_id, "assignment.confirmed", {**base, "my_role": "WORKER"})
    await realtime.emit_to_user(
        hired["owner_id"],
        "assignment.confirmed",
        {**base, "my_role": "DEMAND", "start_code": hired["start_code"], "qr_token": hired["qr_token"]},
    )
    await realtime.emit_job_claimed(hired["job_id"], hired["title"], [hired["trade_code"]], exclude_user=worker_id)


async def accept_job(sm: SM, worker_id: uuid.UUID, job_id: uuid.UUID) -> dict:
    """An on-duty worker claims an OPEN INSTANT job from the nearby feed (first claim wins).

    Uses the same position row lock as offer acceptance, so two workers can never be hired for
    the same opening. Creates a CONFIRMED assignment (origin DIRECT) with a start handshake.
    """
    async with sm() as s, s.begin():
        job = await fetch_one(
            s,
            "SELECT id, title, owner_id, status, demand_type, expires_at, "
            "ST_Y(display_location::geometry) AS lat, ST_X(display_location::geometry) AS lng "
            "FROM jobs WHERE id = :j",
            j=job_id,
        )
        if job is None or job["status"] not in ("OPEN", "PARTIALLY_FILLED") or job["demand_type"] != "INSTANT":
            raise NotFound("NOT_FOUND")
        if job["expires_at"] <= datetime.now(UTC):
            raise Conflict("INVALID_STATE", fields={"status": "EXPIRED"})
        if job["owner_id"] == worker_id:
            raise ValidationFailed("VALIDATION_FAILED", fields={"job_id": "SELF"})
        profile = await fetch_one(
            s,
            "SELECT wp.id FROM worker_profiles wp WHERE wp.user_id = :w AND wp.publication_state = 'PUBLISHED'",
            w=worker_id,
        )
        if profile is None:
            raise Conflict("PROFILE_NOT_PUBLISHED")
        if await safety_public.is_blocked_between(s, worker_id, job["owner_id"]):
            raise NotFound("NOT_FOUND")  # the feed never showed it to them
        await _require_free(s, worker_id)
        positions = await fetch_all(
            s,
            "SELECT p.id FROM job_positions p JOIN worker_trades wt ON wt.trade_code = p.trade_code "
            "AND wt.worker_id = :wp WHERE p.job_id = :j AND p.status IN ('OPEN','PARTIALLY_FILLED') "
            "AND p.filled_count < p.openings ORDER BY p.created_at LIMIT 1",
            wp=profile["id"],
            j=job_id,
        )
        if not positions:
            raise Conflict("POSITION_ALREADY_FILLED")
        hired = await _hire(
            s,
            position_id=positions[0]["id"],
            worker_id=worker_id,
            origin="DIRECT",
            actor_id=worker_id,
        )
    await _broadcast_confirmed(hired, worker_id)
    return {
        "assignment_id": hired["assignment_id"],
        "status": "CONFIRMED",
        "job_id": hired["job_id"],
    }


async def start_assignment(
    sm: SM,
    user_id: uuid.UUID,
    assignment_id: uuid.UUID,
    *,
    start_code: str | None = None,
    qr_token: str | None = None,
) -> dict:
    """CONFIRMED -> IN_PROGRESS. The worker proves they are at the door with the client's
    6-digit start code or QR token; missing or wrong gives 422 INVALID_START_CODE.
    """
    # Counted before the check and in its own transaction, so wrong guesses always count.
    await enforce(sm, "start_code", str(assignment_id))
    async with sm() as s, s.begin():
        a = await fetch_one(
            s,
            "SELECT a.*, j.title FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.id = :id FOR UPDATE OF a",
            id=assignment_id,
        )
        if a is None or user_id not in (a["worker_user_id"], a["demand_user_id"]):
            raise NotFound("NOT_FOUND")
        if user_id != a["worker_user_id"]:
            raise Forbidden("FORBIDDEN")
        if a["status"] != "CONFIRMED":
            raise Conflict("INVALID_STATE", fields={"status": a["status"]})
        code_ok = (
            start_code is not None
            and a["start_code_hash"] is not None
            and constant_time_equals(sha256(start_code), bytes(a["start_code_hash"]))
        )
        qr_ok = (
            qr_token is not None
            and a["qr_token"] is not None
            and constant_time_equals(qr_token.encode(), a["qr_token"].encode())
        )
        if not (code_ok or qr_ok):
            raise ValidationFailed("INVALID_START_CODE", fields={"start_code": "MISMATCH"})
        await execute(
            s,
            "UPDATE assignments SET status = 'IN_PROGRESS', started_at = now(), "
            "version = version + 1, updated_at = now() WHERE id = :id",
            id=assignment_id,
        )
        await _event(s, assignment_id, user_id, "WORKER", "CONFIRMED", "IN_PROGRESS")
    await realtime.emit_to_user(
        a["demand_user_id"], "assignment.started", {"assignment_id": str(assignment_id), "title": a["title"]}
    )
    await realtime.emit_to_user(
        a["worker_user_id"], "assignment.started", {"assignment_id": str(assignment_id), "title": a["title"]}
    )
    return {"assignment_id": assignment_id, "status": "IN_PROGRESS"}


async def submit_completion(
    sm: SM,
    user_id: uuid.UUID,
    assignment_id: uuid.UUID,
    *,
    after_photo_media_id: uuid.UUID,
    completion_note: str,
    payment_received_confirmed: bool,
) -> dict:
    """Worker: IN_PROGRESS -> COMPLETION_PENDING.

    Requires the after photo (owned JOB_PHOTO media), a note (<= 500 chars) and an explicit
    confirmation that the offline payment was received; `false` gives 422 PAYMENT_CONFIRMATION_REQUIRED.
    """
    from app.modules.media import public as media_public

    if not payment_received_confirmed:
        raise ValidationFailed(
            "PAYMENT_CONFIRMATION_REQUIRED",
            "Confirm that the client paid you before marking the job complete.",
            fields={"payment_received_confirmed": "REQUIRED"},
        )
    note = completion_note.strip()
    if not note:
        raise ValidationFailed("VALIDATION_FAILED", fields={"completion_note": "REQUIRED"})
    async with sm() as s, s.begin():
        a = await fetch_one(
            s,
            "SELECT a.*, j.title FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.id = :id FOR UPDATE OF a",
            id=assignment_id,
        )
        if a is None or user_id != a["worker_user_id"]:
            raise NotFound("NOT_FOUND")
        if a["status"] != "IN_PROGRESS":
            raise Conflict("INVALID_STATE", fields={"status": a["status"]})
        await media_public.require_own_media(s, after_photo_media_id, user_id, "JOB_PHOTO")
        await execute(
            s,
            "UPDATE assignments SET status = 'COMPLETION_PENDING', after_photo_media_id = :photo, "
            "completion_note = :note, offline_payment_confirmed_at = now(), "
            "completion_initiated_by = :u, completion_initiated_at = now(), "
            "version = version + 1, updated_at = now() WHERE id = :id",
            photo=after_photo_media_id,
            note=note[:500],
            u=user_id,
            id=assignment_id,
        )
        await _event(s, assignment_id, user_id, "WORKER", "IN_PROGRESS", "COMPLETION_PENDING")
        await notify.notify(
            s,
            a["demand_user_id"],
            "COMPLETION_PENDING",
            f"'{a['title']}' is done — confirm the work to close it.",
            assignment_id=assignment_id,
            job_id=a["job_id"],
        )
    await realtime.emit_to_user(
        a["demand_user_id"],
        "assignment.completion_pending",
        {"assignment_id": str(assignment_id), "title": a["title"], "completion_note": note[:500]},
    )
    return {"assignment_id": assignment_id, "status": "COMPLETION_PENDING"}


async def verify_completion(sm: SM, user_id: uuid.UUID, assignment_id: uuid.UUID) -> dict:
    """Client: COMPLETION_PENDING -> COMPLETED. Sets client_verified_at, opens review rights both ways."""
    async with sm() as s, s.begin():
        a = await fetch_one(
            s,
            "SELECT a.*, j.title FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.id = :id FOR UPDATE OF a",
            id=assignment_id,
        )
        if a is None or user_id not in (a["worker_user_id"], a["demand_user_id"]):
            raise NotFound("NOT_FOUND")
        if user_id != a["demand_user_id"]:
            raise Forbidden("FORBIDDEN")  # only the client verifies the work
        if a["status"] != "COMPLETION_PENDING":
            raise Conflict("INVALID_STATE", fields={"status": a["status"]})
        await execute(
            s,
            "UPDATE assignments SET status = 'COMPLETED', client_verified_at = now(), "
            "completed_at = now(), version = version + 1, updated_at = now() WHERE id = :id",
            id=assignment_id,
        )
        await _event(s, assignment_id, user_id, "DEMAND", "COMPLETION_PENDING", "COMPLETED")
        await _after_completed(s, assignment_id, a["job_id"])
        await notify.notify(
            s,
            a["worker_user_id"],
            "ASSIGNMENT_COMPLETED",
            f"'{a['title']}' is complete. Please leave a review.",
            assignment_id=assignment_id,
        )
    await realtime.emit_to_user(
        a["worker_user_id"],
        "assignment.completed",
        {"assignment_id": str(assignment_id), "title": a["title"]},
    )
    return {"assignment_id": assignment_id, "status": "COMPLETED"}
