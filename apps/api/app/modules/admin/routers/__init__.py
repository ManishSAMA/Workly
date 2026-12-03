"""Builds admin_router = APIRouter(prefix="/admin") from one file per admin area (§6.3.17).

The admin API has about 40 operations, so it is split by area instead of one long router.py.
"""

from fastapi import APIRouter

from app.modules.admin.routers import (
    assignments,
    audit,
    demo,
    jobs,
    match_configs,
    me,
    metrics,
    moderation,
    reports,
    roles,
    system,
    users,
    verification,
)

admin_router = APIRouter(prefix="/admin", tags=["admin"])
admin_router.include_router(me.router)
admin_router.include_router(users.router)
admin_router.include_router(assignments.router)
admin_router.include_router(jobs.router)
admin_router.include_router(verification.router)
admin_router.include_router(reports.router)
admin_router.include_router(moderation.router)
admin_router.include_router(metrics.router)
admin_router.include_router(audit.router)
admin_router.include_router(system.router)
admin_router.include_router(match_configs.router)
admin_router.include_router(roles.router)
admin_router.include_router(demo.router)
