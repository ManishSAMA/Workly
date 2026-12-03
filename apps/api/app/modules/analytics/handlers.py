"""Background-job handlers for analytics (registered with @job_handler).

Job types this module will handle: analytics.track, analytics.rollup_daily, analytics.purge_request_stats.
Handlers must be idempotent: running one twice gives the same result (DB §14.4).
Periodic ones also need a row in app/infra/jobsqueue/schedule.py.
"""

from app.infra.jobsqueue import job_handler  # noqa: F401
