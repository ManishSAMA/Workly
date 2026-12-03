"""Admin routes: /admin/reviews/*, /admin/review-responses/*, /admin/portfolio/*, /admin/work-history/*. Every
write needs a reason and leaves one audit_logs row (ADM-010)."""

from fastapi import APIRouter

router = APIRouter()
