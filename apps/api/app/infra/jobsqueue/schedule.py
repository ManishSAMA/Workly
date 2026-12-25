"""The table of scheduled (periodic) tasks, in one place (SAD §17.9).

Each row: job type -> interval. The scheduler enqueues one job per interval, with a
dedupe_key per time slot so two schedulers can never double-enqueue.
Add a row here when a module adds a periodic handler in its handlers.py.
"""

from datetime import timedelta

SCHEDULE: dict[str, timedelta] = {
    "hiring.expire_offers": timedelta(minutes=1),
    "hiring.expire_jobs": timedelta(minutes=1),
    "hiring.auto_confirm_completion": timedelta(minutes=15),
    "privacy.execute_deletions": timedelta(hours=1),
    "health.purge_expired": timedelta(hours=6),
}
