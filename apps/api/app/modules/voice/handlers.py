"""Background-job handlers for voice (registered with @job_handler).

Job types this module will handle: voice.transcribe, voice.delete_audio, voice.abandon_stale, voice.purge_old.
Handlers must be idempotent: running one twice gives the same result (DB §14.4).
Periodic ones also need a row in app/infra/jobsqueue/schedule.py.
"""

from app.infra.jobsqueue import job_handler  # noqa: F401
