"""Pydantic request (…In) and response (…Out / projection) models for notifications.

Request models extend app.core.schemas.StrictModel (unknown fields are errors);
response models extend ResponseModel and declare only fields that are safe to show (ADR-007).
"""

from app.core.schemas import ResponseModel, StrictModel  # noqa: F401
