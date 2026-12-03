"""Shared Pydantic types used by two or more modules (API §8, §29.3).

Module-specific shapes belong in the module's own schemas.py.
"""

from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class StrictModel(BaseModel):
    """Base for every request body (API-D13): unknown fields are errors, strings are trimmed."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, frozen=True)


class ResponseModel(BaseModel):
    """Base for every response projection. Built from ORM rows or dicts; only declared
    fields are serialised, which is the leak protection of ADR-007."""

    model_config = ConfigDict(from_attributes=True)


class Money(ResponseModel):
    """An amount of money. Always integer paise, never floats (ADR-017)."""

    amount_paise: int = Field(ge=0)
    currency: str = "INR"


class Page(ResponseModel, Generic[T]):
    """One page of a cursor-paginated list (API §3.5)."""

    items: list[T]
    next_cursor: str | None = None


class ErrorBody(BaseModel):
    """Machine-readable error (SAD §16.8). `message` is for developers; the UI translates `code`."""

    model_config = ConfigDict(extra="forbid")
    code: str = Field(examples=["POSITION_ALREADY_FILLED"])
    message: str
    fields: dict[str, str | int] = Field(default_factory=dict)
    correlation_id: str


class ErrorResponse(BaseModel):
    """The error envelope every non-2xx response uses (API §6.1)."""

    error: ErrorBody
