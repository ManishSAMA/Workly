"""Background-job handlers for hiring (registered with @job_handler).

Job types this module will handle: dispatch.round_timeout, assignment.completed,
hiring.expire_pending_assignments, hiring.expire_offers, hiring.auto_confirm_completion.
Handlers must be idempotent: running one twice gives the same result (DB §14.4).
Periodic ones also need a row in app/infra/jobsqueue/schedule.py.
"""

from app.infra.jobsqueue import job_handler  # noqa: F401
