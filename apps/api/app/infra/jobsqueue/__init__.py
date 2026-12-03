"""Database-backed job queue: the transactional outbox (SAD §10.8, §17, ADR-016).

Business code only needs two names:
    from app.infra.jobsqueue import enqueue, job_handler
"""

from app.infra.jobsqueue.enqueue import enqueue
from app.infra.jobsqueue.registry import job_handler

__all__ = ["enqueue", "job_handler"]
