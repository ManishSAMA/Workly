"""Builds the /api/v1 router by including every module router, in API Design §9 order.

main.py mounts this once: app.include_router(api_router, prefix="/api/v1").
Paths in each comment are relative to /api/v1.
"""

from fastapi import APIRouter

from app.modules.admin.routers import admin_router
from app.modules.analytics.router import router as analytics_router
from app.modules.catalog.router import router as catalog_router
from app.modules.demand.router import router as demand_router
from app.modules.health.router import router as health_router
from app.modules.hiring.router import router as hiring_router
from app.modules.identity.router import router as identity_router
from app.modules.jobs.router import router as jobs_router
from app.modules.matching.router import router as matching_router
from app.modules.media.router import router as media_router
from app.modules.notifications.router import router as notifications_router
from app.modules.privacy.router import router as privacy_router
from app.modules.realtime.router import router as realtime_router
from app.modules.reviews.router import router as reviews_router
from app.modules.safety.router import router as safety_router
from app.modules.verification.router import router as verification_router
from app.modules.voice.router import router as voice_router
from app.modules.workers.router import router as workers_router

api_router = APIRouter()
api_router.include_router(identity_router)  # /auth/*, /me, /me/capabilities/*, /me/sessions/*
api_router.include_router(catalog_router)  # /catalog/trades, /catalog/skills, /catalog/localities
api_router.include_router(media_router)  # /media/uploads, /media/{id}/finalize, /media/{id}
api_router.include_router(workers_router)  # /worker/profile*, /worker/availability, /worker/portfolio* ...
api_router.include_router(voice_router)  # /worker/voice-extractions*
api_router.include_router(demand_router)  # /demand/profile
api_router.include_router(jobs_router)  # /jobs, /jobs/{id}, /jobs/{id}/publish|close|cancel|...
api_router.include_router(matching_router)  # /workers/search, /workers/{user_id}, /matching/*
api_router.include_router(hiring_router)  # /positions/{id}/applications|offers, /applications*, /offers*, ...
api_router.include_router(reviews_router)  # /assignments/{id}/review, /reviews/{id}/response, /users/{id}/reviews
api_router.include_router(verification_router)  # /me/verifications, /verification/{kind}/start
api_router.include_router(safety_router)  # /blocks*, /reports*
api_router.include_router(notifications_router)  # /notifications*, /me/notification-preferences
api_router.include_router(privacy_router)  # /privacy/consents, /privacy/requests*, /me/deletion-requests*
api_router.include_router(analytics_router)  # /analytics/events
api_router.include_router(admin_router)  # /admin/*  (audit has no router of its own)
api_router.include_router(health_router)  # /health/live, /health/ready
api_router.include_router(realtime_router)  # /ws (WebSocket)
