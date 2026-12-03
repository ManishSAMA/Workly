"""Public interface of the hiring module: the ONLY names other modules may import (SAD §9.5)."""

from app.modules.hiring.service import on_job_cancelled, start_instant_dispatch

__all__ = ["on_job_cancelled", "start_instant_dispatch"]
