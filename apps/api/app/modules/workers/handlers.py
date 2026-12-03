"""Background-job handlers for workers (registered with @job_handler).

Job types this module will handle: worker.profile_published, worker.availability_changed,
worker.expire_available_now, workers.expire_available_now (scheduled).
Handlers must be idempotent: running one twice gives the same result (DB §14.4).
Periodic ones also need a row in app/infra/jobsqueue/schedule.py.
"""

from app.infra.jobsqueue import job_handler  # noqa: F401
