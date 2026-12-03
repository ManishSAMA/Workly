"""Request and response models for identity (API §10). Field names and shapes follow the API doc."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field

from app.core.schemas import ResponseModel, StrictModel

CapabilityCode = Literal["WORKER", "DEMAND"]
ConsentPurpose = Literal[
    "TERMS_PRIVACY",
    "PROFILE_PUBLICATION",
    "LOCATION_MATCHING",
    "CONTACT_REVEAL",
    "VOICE_PROCESSING",
    "OPTIONAL_NOTIFICATIONS",
    "MOCK_VERIFICATION_DEMO",
]


class OtpRequestIn(StrictModel):
    """Phone in any common Indian format; normalised server-side to E.164 (+91XXXXXXXXXX)."""

    phone: str | None = Field(default=None, min_length=10, max_length=16, examples=["+919999900001"])
    purpose: Literal["SIGN_IN", "REAUTH"] = "SIGN_IN"


class OtpChallengeOut(ResponseModel):
    challenge_id: uuid.UUID
    expires_in_seconds: int
    resend_after_seconds: int
    dev_code: str | None = None  # only when OTP_MOCK_ECHO=true (local/demo)


class OtpVerifyIn(StrictModel):
    """`phone` is an implementation addition [IMPL-01]: otp_challenges stores only a hash of the
    number, so a first sign-in needs the number again to create the account. Required for
    SIGN_IN challenges, must be absent for REAUTH. It must hash to the challenge's phone_hash."""

    challenge_id: uuid.UUID
    phone: str | None = Field(default=None, min_length=10, max_length=16)
    code: str = Field(pattern=r"^[0-9]{6}$")
    device_label: str | None = Field(default=None, max_length=60)


class SessionUser(ResponseModel):
    id: uuid.UUID
    display_name: str | None
    locale: Literal["en", "hi"]
    status: Literal["ACTIVE", "DEACTIVATED", "PENDING_DELETION"]
    capabilities: list[CapabilityCode]
    is_admin: bool
    is_new: bool
    pending_consents: list[ConsentPurpose]


class SignInOut(ResponseModel):
    access_token: str
    token_type: Literal["Bearer"] = "Bearer"  # noqa: S105 (a scheme name, not a secret)
    expires_in: int
    user: SessionUser


class ReauthOut(ResponseModel):
    recent_auth_until: datetime


class MeOut(ResponseModel):
    """The caller's own account. Contains their own phone: owner projection only (SAD §20.10)."""

    id: uuid.UUID
    phone_e164: str
    display_name: str | None
    locale: Literal["en", "hi"]
    status: Literal["ACTIVE", "DEACTIVATED", "PENDING_DELETION"]
    capabilities: list[CapabilityCode]
    is_admin: bool
    has_worker_profile: bool
    has_demand_profile: bool
    pending_consents: list[ConsentPurpose]
    deletion_scheduled_for: datetime | None
    version: int
    created_at: datetime


class MePatchIn(StrictModel):
    expected_version: int = Field(ge=1)
    display_name: str | None = Field(default=None, min_length=2, max_length=60)
    locale: Literal["en", "hi"] | None = None


class CapabilityIn(StrictModel):
    """Only used for `demand`; send no body for `worker`."""

    demand_display_name: str | None = Field(default=None, min_length=2, max_length=60)
    account_kind: Literal["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"] = "HOUSEHOLD"
    business_name: str | None = Field(default=None, max_length=100)


class CapabilityOut(ResponseModel):
    me: MeOut
    access_token: str  # fresh token: the old one's `caps` claim is now stale
    expires_in: int


class SessionOut(ResponseModel):
    id: uuid.UUID
    device_label: str | None
    created_at: datetime
    last_used_at: datetime
    is_current: bool


class SessionsOut(ResponseModel):
    items: list[SessionOut]
