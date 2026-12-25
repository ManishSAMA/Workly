"""Account deletion (SAD §13.12): ask, wait out the grace period, then erase.

Asking hides the account at once: the worker profile is paused and open jobs are cancelled. The
person can still sign in and change their mind until the grace period ends. Then execute_due()
erases everything that identifies them. Rows other people rely on (their hires, the reviews they
wrote) stay, but show "Deleted user" and hold no contact details.
"""

import secrets
import uuid
from datetime import UTC, datetime, timedelta

import structlog
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.core.errors import Conflict, NotFound
from app.core.ids import new_id
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.hiring import public as hiring_public
from app.modules.identity import public as identity_public
from app.modules.media import public as media_public
from app.modules.notifications import public as notify

type SM = async_sessionmaker[AsyncSession]
log = structlog.get_logger("privacy")

OPEN = "('SUBMITTED','VERIFIED','IN_PROGRESS')"
DELETED_NAME = "Deleted user"


async def request_deletion(sm: SM, user_id: uuid.UUID) -> dict:
    """Start the grace period.

    Raises:
        Conflict(LIVE_ASSIGNMENTS): there is a hire that has to be finished or cancelled first.
        Conflict(DELETION_ALREADY_REQUESTED): one is running already.
        Conflict(ADMIN_ROLE_HELD): an administrator must hand over their role first.
    """
    async with sm() as s, s.begin():
        await fetch_one(s, "SELECT 1 FROM users WHERE id = :u FOR UPDATE", u=user_id)
        if await fetch_one(
            s,
            "SELECT 1 FROM assignments WHERE :u IN (worker_user_id, demand_user_id) "
            "AND status IN ('CONFIRMED','IN_PROGRESS','COMPLETION_PENDING') LIMIT 1",
            u=user_id,
        ):
            raise Conflict("LIVE_ASSIGNMENTS")
        if await fetch_one(s, "SELECT 1 FROM admin_role_grants WHERE user_id = :u AND revoked_at IS NULL", u=user_id):
            raise Conflict("ADMIN_ROLE_HELD")
        if await fetch_one(
            s,
            f"SELECT 1 FROM privacy_requests WHERE user_id = :u AND kind = 'DELETION' AND status IN {OPEN}",  # noqa: S608
            u=user_id,
        ):
            raise Conflict("DELETION_ALREADY_REQUESTED")
        due = datetime.now(UTC) + timedelta(days=settings.deletion_grace_days)
        await execute(
            s,
            "INSERT INTO privacy_requests (id, user_id, kind, scheduled_for) VALUES (:id, :u, 'DELETION', :due)",
            id=new_id(),
            u=user_id,
            due=due,
        )
        await execute(
            s,
            "UPDATE users SET status = 'PENDING_DELETION', version = version + 1, updated_at = now() WHERE id = :u",
            u=user_id,
        )
        await _hide(s, user_id)
        await notify.notify(
            s, user_id, "ACCOUNT_DELETION", "Your account will be deleted", "You can stop this in Settings, Privacy."
        )
    return {"scheduled_for": due}


async def _hide(s: AsyncSession, user_id: uuid.UUID) -> None:
    """Take the person off the marketplace: profile, open jobs, offers and applications."""
    await execute(
        s,
        "UPDATE worker_profiles SET publication_state = 'PAUSED', updated_at = now() "
        "WHERE user_id = :u AND publication_state = 'PUBLISHED'",
        u=user_id,
    )
    for job in await fetch_all(
        s,
        "UPDATE jobs SET status = 'CANCELLED', dispatch_status = CASE WHEN demand_type = 'INSTANT' THEN 'CANCELLED' END, "
        "version = version + 1, updated_at = now() WHERE owner_id = :u AND status IN ('OPEN','PARTIALLY_FILLED') "
        "RETURNING id",
        u=user_id,
    ):
        await hiring_public.on_job_cancelled(s, job["id"])
    await execute(
        s,
        "UPDATE offers SET status = 'DECLINED', responded_at = now() WHERE worker_user_id = :u AND status = 'SENT'",
        u=user_id,
    )
    await execute(
        s,
        "UPDATE applications SET status = 'WITHDRAWN', updated_at = now() "
        "WHERE worker_user_id = :u AND status IN ('SUBMITTED','SHORTLISTED')",
        u=user_id,
    )


async def cancel_deletion(sm: SM, user_id: uuid.UUID) -> None:
    """Keep the account. The profile stays paused, so going public again is the person's own choice."""
    async with sm() as s, s.begin():
        if not await execute(
            s,
            "UPDATE privacy_requests SET status = 'CANCELLED', updated_at = now() "
            "WHERE user_id = :u AND kind = 'DELETION' AND status = 'SUBMITTED'",
            u=user_id,
        ):
            raise NotFound("NOT_FOUND")
        await execute(
            s,
            "UPDATE users SET status = 'ACTIVE', version = version + 1, updated_at = now() "
            "WHERE id = :u AND status = 'PENDING_DELETION'",
            u=user_id,
        )


async def execute_due(sm: SM) -> int:
    """Erase every account whose grace period is over. Each account is its own transaction."""
    async with sm() as s:
        due = await fetch_all(
            s,
            "SELECT id, user_id FROM privacy_requests WHERE kind = 'DELETION' AND status = 'SUBMITTED' "
            "AND scheduled_for <= now() ORDER BY scheduled_for LIMIT 50",
        )
    done = 0
    for request in due:
        done += await _erase(sm, request["id"], request["user_id"])
    return done


async def _erase(sm: SM, request_id: uuid.UUID, user_id: uuid.UUID) -> int:
    async with sm() as s, s.begin():
        # Re-check under a lock: they may have cancelled, or another worker may be on it.
        if (
            await fetch_one(
                s,
                "SELECT 1 FROM privacy_requests WHERE id = :id AND status = 'SUBMITTED' FOR UPDATE SKIP LOCKED",
                id=request_id,
            )
            is None
        ):
            return 0
        await _hide(s, user_id)
        phone = await fetch_one(s, "SELECT phone_hash, email FROM users WHERE id = :u FOR UPDATE", u=user_id)
        assert phone is not None  # privacy_requests.user_id references users
        await execute(
            s,
            "DELETE FROM otp_challenges WHERE phone_hash = :h OR email = :e",
            h=phone["phone_hash"],
            e=phone["email"],
        )
        await identity_public.revoke_all_sessions(s, user_id, "ACCOUNT_DELETED")
        await execute(
            s,
            "UPDATE users SET status = 'DELETED', status_reason = 'USER_REQUEST', phone_e164 = NULL, email = NULL, "
            "email_verified_at = NULL, phone_verified_at = NULL, phone_hash = :random, display_name = :name, "
            "version = version + 1, updated_at = now() WHERE id = :u",
            random=secrets.token_bytes(32),  # the column is unique and required; this matches no phone number
            name=DELETED_NAME,
            u=user_id,
        )
        worker = await fetch_one(s, "SELECT id FROM worker_profiles WHERE user_id = :u", u=user_id)
        if worker:
            await execute(s, "DELETE FROM portfolio_items WHERE worker_id = :w", w=worker["id"])
            await execute(s, "DELETE FROM worker_work_history WHERE worker_id = :w", w=worker["id"])
            await execute(
                s,
                "UPDATE worker_profiles SET display_name = :name, bio = NULL, photo_media_id = NULL, "
                "preferences = '{}'::jsonb, base_location = display_location, updated_at = now() WHERE id = :w",
                name=DELETED_NAME,
                w=worker["id"],
            )
            await execute(
                s,
                "UPDATE worker_availability SET available_now_until = NULL, weekly_schedule = '{}'::jsonb, "
                "status_note = NULL WHERE worker_id = :w",
                w=worker["id"],
            )
        await execute(
            s,
            "UPDATE demand_profiles SET display_name = :name, business_name = NULL, updated_at = now() WHERE user_id = :u",
            name=DELETED_NAME,
            u=user_id,
        )
        await execute(
            s,
            "UPDATE jobs SET address_line = NULL, location = display_location, before_photo_media_id = NULL "
            "WHERE owner_id = :u",
            u=user_id,
        )
        await execute(
            s,
            "UPDATE job_revisions r SET content = r.content - 'address_line' FROM jobs j "
            "WHERE r.job_id = j.id AND j.owner_id = :u",
            u=user_id,
        )
        await execute(s, "UPDATE applications SET message = NULL WHERE worker_user_id = :u", u=user_id)
        await execute(s, "DELETE FROM notifications WHERE user_id = :u", u=user_id)
        await execute(s, "DELETE FROM notification_preferences WHERE user_id = :u", u=user_id)
        await execute(s, "DELETE FROM blocks WHERE blocker_id = :u OR blocked_id = :u", u=user_id)
        await execute(s, "DELETE FROM idempotency_records WHERE user_id = :u", u=user_id)
        keys = await media_public.mark_owner_media_deleted(s, user_id)
        await execute(
            s,
            "UPDATE privacy_requests SET status = 'COMPLETED', completed_at = now(), updated_at = now() WHERE id = :id",
            id=request_id,
        )
    identity_public.forget(user_id)
    await media_public.delete_objects(keys)
    log.info("account_erased", request_id=str(request_id), files=len(keys))
    return 1
