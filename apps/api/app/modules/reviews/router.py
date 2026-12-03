"""HTTP routes for reviews. Thin by design: declare auth, idempotency and rate limits,
call one service function, return a response projection. No business rules here (SAD §6.4).

Planned routes (API §19): /assignments/{id}/review, /reviews/{id}/response, /users/{id}/reviews
"""

from fastapi import APIRouter

router = APIRouter(tags=["reviews"])

# Endpoints are added here as the module is built. Copy the documented example in
# API Design §29.2 (hiring.apply_to_position) for the expected style.
