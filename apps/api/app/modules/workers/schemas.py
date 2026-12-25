"""Request and response shapes for the workers module (API §13, MVP subset).

Money is always integer paise (₹1 = 100 paise), never floats (ADR-017).
"""

import uuid

from pydantic import Field, model_validator

from app.core.schemas import StrictModel


class WorkerTradeIn(StrictModel):
    trade_code: str
    is_primary: bool = False
    experience_years: int = Field(ge=0, le=60)
    skill_level: str | None = Field(default=None, pattern="^(HELPER|SEMI_SKILLED|SKILLED|EXPERT)$")
    expected_hourly_paise: int | None = Field(default=None, ge=0)
    expected_daily_paise: int | None = Field(default=None, ge=0)
    expected_monthly_paise: int | None = Field(default=None, ge=0)
    wage_negotiable: bool = True


class WorkerProfileIn(StrictModel):
    """The whole editable profile. PUT replaces trades and skills with these lists."""

    display_name: str = Field(min_length=2, max_length=60)
    bio: str | None = Field(default=None, max_length=500)
    locality_id: uuid.UUID
    # Exact base point (from the device). Optional: without it the locality centre is used.
    # It is never shown to anyone; the public profile shows a point snapped to a ~500 m grid.
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    service_radius_km: float = Field(default=10, ge=1, le=50)
    trades: list[WorkerTradeIn] = Field(min_length=1, max_length=5)
    skills: list[str] = Field(default_factory=list, max_length=30)
    photo_media_id: uuid.UUID | None = None
    preferences: dict = Field(default_factory=dict)  # food/accommodation/transport/shift (DB §5.5.1)

    @model_validator(mode="after")
    def one_primary_trade(self) -> "WorkerProfileIn":
        if sum(t.is_primary for t in self.trades) != 1:
            raise ValueError("exactly one trade must have is_primary = true")
        if len({t.trade_code for t in self.trades}) != len(self.trades):
            raise ValueError("each trade may appear only once")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("send both lat and lng, or neither")
        return self


class AvailabilityIn(StrictModel):
    """`available_now` true starts an "available now" window of `hours` hours (it ends by itself)."""

    available_now: bool
    hours: int = Field(default=4, ge=1, le=12)
    weekly_schedule: dict[str, list[list[str]]] | None = None  # {"mon": [["09:00","18:00"]], ...} IST
    status_note: str | None = Field(default=None, max_length=120)


class WorkHistoryIn(StrictModel):
    """One past job, in the worker's own words. It is self-declared and shown as such."""

    trade_code: str = Field(max_length=40)
    title: str = Field(min_length=3, max_length=100)
    description: str | None = Field(default=None, max_length=300)
    employer_label: str | None = Field(default=None, max_length=60)
    start_year: int | None = Field(default=None, ge=1970, le=2100)
    end_year: int | None = Field(default=None, ge=1970, le=2100)

    @model_validator(mode="after")
    def years_in_order(self) -> "WorkHistoryIn":
        if self.start_year and self.end_year and self.end_year < self.start_year:
            raise ValueError("end_year is before start_year")
        return self


class PortfolioIn(StrictModel):
    media_id: uuid.UUID
    caption: str | None = Field(default=None, max_length=200)
    trade_code: str | None = None
