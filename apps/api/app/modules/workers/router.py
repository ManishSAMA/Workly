"""HTTP routes for workers. Thin by design: declare auth, idempotency and rate limits,
call one service function, return a response projection. No business rules here (SAD §6.4).

Planned routes (API §13): /worker/profile*, /worker/availability, /worker/unavailable-ranges,
                          /worker/portfolio*, /worker/work-history*
"""

from fastapi import APIRouter

router = APIRouter(tags=["workers"])

# Endpoints are added here as the module is built. Copy the documented example in
# API Design §29.2 (hiring.apply_to_position) for the expected style.
