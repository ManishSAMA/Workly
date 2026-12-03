"""Admin routes: /admin/jobs/*, /admin/job-media/*. Every write needs a reason and leaves one audit_logs row
(ADM-010)."""

from fastapi import APIRouter

router = APIRouter()
