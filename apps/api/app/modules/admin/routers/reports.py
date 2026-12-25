"""Admin routes: /admin/reports, the moderation queue. Every write needs a reason or a note and leaves
one audit_logs row (ADM-010)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import Conflict, NotFound
from app.core.ids import new_id
from app.core.schemas import StrictModel
from app.infra.db.sql import execute, fetch_all, fetch_one
from app.modules.admin.routers.moderation import remove_review, remove_review_response
from app.modules.admin.service import SM, Admin, require_roles
from app.modules.audit import public as audit
from app.modules.hiring import public as hiring_public
from app.modules.identity import public as identity_public
from app.modules.notifications import public as notify
from app.modules.realtime import public as realtime

router = APIRouter()
Moderator = Annotated[Admin, Depends(require_roles("MODERATOR"))]

OPEN = ("OPEN", "ASSIGNED", "AWAITING_INFO")
Outcome = Literal["NO_ACTION", "CONTENT_REMOVED", "WARNING", "JOB_SUSPENDED", "ACCOUNT_SUSPENDED"]


class ResolveIn(StrictModel):
    """`reason` is shown to the person who reported, so write it for them."""

    outcome: Outcome
    reason: str = Field(min_length=5, max_length=300)


class NoteIn(StrictModel):
    body: str = Field(min_length=1, max_length=2000)


@router.get("/reports")
async def queue(sm: SM, _: Moderator, status: Literal["OPEN", "CLOSED"] = "OPEN") -> dict:
    """Open reports with the most urgent and oldest first, or the last 100 closed ones."""
    where, order = (
        ("r.status IN ('OPEN','ASSIGNED','AWAITING_INFO')", "r.priority DESC, r.created_at")
        if status == "OPEN"
        else ("r.status IN ('RESOLVED','DISMISSED')", "r.resolved_at DESC")
    )
    async with sm() as s:
        items = await fetch_all(
            s,
            "SELECT r.id, r.target_type, r.category, r.description, r.priority, r.status, r.outcome, r.created_at, "  # noqa: S608  fixed fragments
            "r.resolved_at, r.subject_user_id, su.display_name AS subject_name, ru.display_name AS reporter_name, "
            "au.display_name AS assignee_name, (SELECT count(*) FROM reports x WHERE x.subject_user_id = r.subject_user_id) "
            f"AS subject_report_count FROM reports r {PEOPLE} WHERE {where} ORDER BY {order} LIMIT 100",
        )
    return {"items": items}


PEOPLE = (
    "JOIN users ru ON ru.id = r.reporter_id LEFT JOIN users su ON su.id = r.subject_user_id "
    "LEFT JOIN users au ON au.id = r.assigned_to"
)

# What the moderator needs to see about each kind of target.
TARGET_SQL = {
    "USER": "SELECT display_name AS title, status FROM users WHERE id = :t",
    "JOB": "SELECT j.title, j.status, r.content->>'description' AS text FROM jobs j "
    "LEFT JOIN job_revisions r ON r.id = j.current_revision_id WHERE j.id = :t",
    "ASSIGNMENT": "SELECT j.title, a.status, a.completion_note AS text FROM assignments a JOIN jobs j ON j.id = a.job_id "
    "WHERE a.id = :t",
    "REVIEW": "SELECT overall_score || ' stars' AS title, status, comment AS text FROM reviews WHERE id = :t",
    "REVIEW_RESPONSE": "SELECT 'Answer to a review' AS title, status, body AS text FROM review_responses "
    "WHERE review_id = :t",
}


@router.get("/reports/{report_id}")
async def detail(report_id: uuid.UUID, sm: SM, _: Moderator) -> dict:
    async with sm() as s:
        report = await fetch_one(
            s,
            "SELECT r.*, su.display_name AS subject_name, su.status AS subject_status, ru.display_name AS reporter_name, "  # noqa: S608
            f"au.display_name AS assignee_name FROM reports r {PEOPLE} WHERE r.id = :id",
            id=report_id,
        )
        if report is None:
            raise NotFound("NOT_FOUND")
        sql = TARGET_SQL.get(report["target_type"])
        report["target"] = await fetch_one(s, sql, t=report["target_id"]) if sql else None
        report["notes"] = await fetch_all(
            s,
            "SELECT n.id, n.body, n.created_at, u.display_name AS author_name FROM report_notes n "
            "JOIN users u ON u.id = n.author_id WHERE n.report_id = :id ORDER BY n.created_at",
            id=report_id,
        )
        report["other_reports"] = await fetch_all(
            s,
            "SELECT id, category, status, outcome, created_at FROM reports WHERE subject_user_id = :u AND id <> :id "
            "ORDER BY created_at DESC LIMIT 20",
            u=report["subject_user_id"],
            id=report_id,
        )
    return report


@router.post("/reports/{report_id}/assign")
async def assign_to_me(report_id: uuid.UUID, sm: SM, admin: Moderator) -> dict:
    """Take the report, so two moderators do not work on the same one."""
    async with sm() as s, s.begin():
        await _open_report(s, report_id)
        await execute(
            s,
            "UPDATE reports SET status = 'ASSIGNED', assigned_to = :a, version = version + 1, updated_at = now() "
            "WHERE id = :id",
            a=admin.user_id,
            id=report_id,
        )
        await _audit(s, admin, "report.assign", report_id, None)
    return {"id": report_id, "status": "ASSIGNED"}


@router.post("/reports/{report_id}/notes", status_code=201)
async def add_note(report_id: uuid.UUID, body: NoteIn, sm: SM, admin: Moderator) -> dict:
    """An internal note. Neither the reporter nor the reported person ever sees it."""
    async with sm() as s, s.begin():
        if await fetch_one(s, "SELECT 1 FROM reports WHERE id = :id", id=report_id) is None:
            raise NotFound("NOT_FOUND")
        note_id = new_id()
        await execute(
            s,
            "INSERT INTO report_notes (id, report_id, author_id, body) VALUES (:id, :r, :a, :b)",
            id=note_id,
            r=report_id,
            a=admin.user_id,
            b=body.body,
        )
        await _audit(s, admin, "report.note", report_id, None)
    return {"id": note_id}


@router.post("/reports/{report_id}/resolve")
async def resolve(report_id: uuid.UUID, body: ResolveIn, sm: SM, admin: Moderator) -> dict:
    """Close the report and carry out its outcome in the same transaction."""
    suspended: uuid.UUID | None = None
    async with sm() as s, s.begin():
        report = await _open_report(s, report_id)
        subject = report["subject_user_id"]
        if subject == admin.user_id or report["reporter_id"] == admin.user_id:
            raise Conflict("CANNOT_DECIDE_OWN")
        if body.outcome == "ACCOUNT_SUSPENDED":
            await execute(
                s,
                "UPDATE users SET status = 'SUSPENDED', status_reason = 'ADMIN_SUSPENDED', version = version + 1, "
                "updated_at = now() WHERE id = :u AND status IN ('ACTIVE','PENDING_DELETION')",
                u=subject,
            )
            await identity_public.revoke_all_sessions(s, subject, "ACCOUNT_SUSPENDED")
            suspended = subject
        elif body.outcome == "JOB_SUSPENDED":
            await _suspend_job(s, report)
        elif body.outcome == "CONTENT_REMOVED":
            if report["target_type"] == "REVIEW":
                await remove_review(s, report["target_id"])
            elif report["target_type"] == "REVIEW_RESPONSE":
                await remove_review_response(s, report["target_id"])
            else:
                raise Conflict("OUTCOME_DOES_NOT_FIT", fields={"target_type": report["target_type"]})
        elif body.outcome == "WARNING":
            await notify.notify(s, subject, "WARNING", "A warning from the Workly team", body.reason)
        await execute(
            s,
            "UPDATE reports SET status = :st, outcome = :o, outcome_reason = :r, resolved_at = now(), "
            "assigned_to = COALESCE(assigned_to, :a), version = version + 1, updated_at = now() WHERE id = :id",
            st="DISMISSED" if body.outcome == "NO_ACTION" else "RESOLVED",
            o=body.outcome,
            r=body.reason,
            a=admin.user_id,
            id=report_id,
        )
        await notify.notify(
            s,
            report["reporter_id"],
            "REPORT_RESOLVED",
            "We looked into your report",
            body.reason,
            report_id=report_id,
        )
        await _audit(s, admin, "report.resolve", report_id, body.reason, outcome=body.outcome)
    if suspended:
        identity_public.forget(suspended)
        await realtime.disconnect_user(suspended)
    return {"id": report_id, "outcome": body.outcome}


async def _open_report(s: AsyncSession, report_id: uuid.UUID) -> dict:
    """The report, locked. 404 when unknown, 409 when somebody already closed it."""
    report = await fetch_one(s, "SELECT * FROM reports WHERE id = :id FOR UPDATE", id=report_id)
    if report is None:
        raise NotFound("NOT_FOUND")
    if report["status"] not in OPEN:
        raise Conflict("INVALID_STATE", fields={"status": report["status"]})
    return report


async def _suspend_job(s: AsyncSession, report: dict) -> None:
    """Take a reported job down: no new hires, and its open offers and live hires end."""
    if report["target_type"] != "JOB":
        raise Conflict("OUTCOME_DOES_NOT_FIT", fields={"target_type": report["target_type"]})
    if not await execute(
        s,
        "UPDATE jobs SET status = 'SUSPENDED', dispatch_status = CASE WHEN demand_type = 'INSTANT' THEN 'CANCELLED' END, "
        "version = version + 1, updated_at = now() WHERE id = :j AND status IN ('OPEN','PARTIALLY_FILLED','FILLED')",
        j=report["target_id"],
    ):
        raise Conflict("JOB_NOT_ACTIVE")
    await hiring_public.on_job_cancelled(s, report["target_id"])
    await notify.notify(
        s, report["subject_user_id"], "JOB_SUSPENDED", "One of your jobs was taken down", job_id=report["target_id"]
    )


async def _audit(
    s: AsyncSession, admin: Admin, action: str, report_id: uuid.UUID, reason: str | None, **meta: object
) -> None:
    await audit.record(
        s,
        actor_id=admin.user_id,
        actor_role=admin.role_label,
        action=action,
        target_type="REPORT",
        target_id=report_id,
        reason=reason,
        **meta,
    )
