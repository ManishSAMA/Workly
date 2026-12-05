"""Request shapes for the jobs module (API §16, MVP subset).

Pay is integer paise per `pay_unit` (₹800/day = pay_paise 80000, pay_unit "DAY").
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.core.schemas import StrictModel


class PositionIn(StrictModel):
    trade_code: str
    required_skills: list[str] = Field(default_factory=list, max_length=10)
    openings: int = Field(default=1, ge=1, le=100)
    min_experience_years: int = Field(default=0, ge=0, le=60)
    pay_paise: int = Field(gt=0)
    pay_unit: Literal["HOUR", "DAY", "MONTH", "JOB"] = "DAY"
    pay_negotiable: bool = False
    benefits: dict[Literal["food", "accommodation", "transport"], Literal["PROVIDED", "NOT_PROVIDED"]] = Field(
        default_factory=dict
    )


class JobIn(StrictModel):
    """A new job. INSTANT = someone now (dispatch); PROJECT = days of work; EMPLOYMENT = a job opening."""

    demand_type: Literal["INSTANT", "PROJECT", "EMPLOYMENT"]
    title: str = Field(min_length=5, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    locality_id: uuid.UUID
    # Dynamic service-request form (mobile client app): the issue category of the (single-trade)
    # position, the selected checklist tags, and one "before" photo of the problem.
    issue_category: str | None = Field(default=None, max_length=40)
    checklist: list[str] = Field(default_factory=list, max_length=10)
    before_photo_media_id: uuid.UUID | None = None
    # Exact site point; optional (else the locality centre). Never shown to workers before hiring.
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    address_line: str | None = Field(default=None, max_length=200)  # shown only to hired workers
    search_radius_km: float = Field(default=10, ge=1, le=50)
    start_at: datetime | None = None
    arrive_within_min: Literal[30, 60, 120] | None = None
    duration_days: int | None = Field(default=None, ge=1, le=365)
    employment_type: Literal["FULL_TIME", "PART_TIME", "CONTRACT"] | None = None
    expires_in_days: int = Field(default=14, ge=1, le=60)
    positions: list[PositionIn] = Field(min_length=1, max_length=10)
    media_ids: list[uuid.UUID] = Field(default_factory=list, max_length=4)

    @model_validator(mode="after")
    def fields_for_type(self) -> "JobIn":
        """The per-type rules of the jobs table CHECK constraints, as clear 422 errors."""
        if self.demand_type == "INSTANT" and self.arrive_within_min is None:
            raise ValueError("INSTANT jobs need arrive_within_min (30, 60 or 120)")
        if self.demand_type == "PROJECT" and (self.duration_days is None or self.start_at is None):
            raise ValueError("PROJECT jobs need start_at and duration_days")
        if self.demand_type == "EMPLOYMENT" and self.employment_type is None:
            raise ValueError("EMPLOYMENT jobs need employment_type")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("send both lat and lng, or neither")
        return self
