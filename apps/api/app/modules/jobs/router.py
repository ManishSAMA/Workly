"""HTTP routes for jobs. Thin by design: declare auth, idempotency and rate limits,
call one service function, return a response projection. No business rules here (SAD §6.4).

Planned routes (API §16): /jobs, /jobs/{id}, /jobs/{id}/publish|close|cancel|repost|dispatch|applications
"""

from fastapi import APIRouter

router = APIRouter(tags=["jobs"])

# Endpoints are added here as the module is built. Copy the documented example in
# API Design §29.2 (hiring.apply_to_position) for the expected style.
