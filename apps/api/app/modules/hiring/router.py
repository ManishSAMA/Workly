"""HTTP routes for hiring. Thin by design: declare auth, idempotency and rate limits,
call one service function, return a response projection. No business rules here (SAD §6.4).

Planned routes (API §18): /positions/{id}/applications|offers, /applications*, /offers*, /assignments* (except review)
"""

from fastapi import APIRouter

router = APIRouter(tags=["hiring"])

# Endpoints are added here as the module is built. Copy the documented example in
# API Design §29.2 (hiring.apply_to_position) for the expected style.
