"""Admin routes: /admin/demo/reset (non-production only). Every write needs a reason and leaves one audit_logs
row (ADM-010)."""

from fastapi import APIRouter

router = APIRouter()
