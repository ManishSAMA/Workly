"""Pydantic request models for safety. Unknown fields are errors (StrictModel)."""

import uuid
from typing import Literal

from pydantic import Field

from app.core.schemas import StrictModel

TargetType = Literal["USER", "JOB", "ASSIGNMENT", "REVIEW", "REVIEW_RESPONSE"]
Category = Literal[
    "FRAUD",
    "HARASSMENT",
    "UNSAFE_CONDITIONS",
    "FAKE_JOB",
    "NON_PAYMENT",
    "MISCONDUCT",
    "NO_SHOW",
    "COMPLETION_DISPUTE",
    "DISCRIMINATION",
    "INAPPROPRIATE_CONTENT",
    "PRIVACY",
    "OTHER",
]


class ReportIn(StrictModel):
    """A problem with a person, a job, a hire or a review."""

    target_type: TargetType
    target_id: uuid.UUID
    category: Category
    description: str = Field(min_length=10, max_length=1000)


class BlockIn(StrictModel):
    user_id: uuid.UUID
