"""SQLAlchemy ORM models for the identity module's tables (DB §5.2).

The tables are created by Alembic 0001_initial from the DDL in DB §5.2; these classes mirror
it column for column, including index names, so `alembic check` reports no drift.
CHECK constraints live in the database (the DDL); the domain layer validates the same rules
earlier with clearer errors.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.ids import new_id
from app.infra.db.base import Base


class User(Base):
    """One person. Capabilities and admin roles hang off this row (DB §5.2 `users`)."""

    __tablename__ = "users"
    __table_args__ = (
        # Names match the ones PostgreSQL generated for the DDL's inline UNIQUE.
        UniqueConstraint("phone_e164", name="users_phone_e164_key"),
        UniqueConstraint("phone_hash", name="users_phone_hash_key"),
        Index("uq_users_email", text("lower(email)"), unique=True, postgresql_where=text("email IS NOT NULL")),
        Index("ix_users_status", "status", postgresql_where=text("status <> 'ACTIVE'")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)
    phone_e164: Mapped[str | None] = mapped_column(Text)  # NULL for email-only users and after deletion
    email: Mapped[str | None] = mapped_column(Text)  # NULL for phone-only users; unique per migration 0003
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # HMAC(PHONE_PEPPER, e164): lookups. Email-only users get HMAC(PHONE_PEPPER, "mailto:"+email)
    # so the unique index and the rate limits keep working without a phone number.
    phone_hash: Mapped[bytes] = mapped_column(LargeBinary)
    display_name: Mapped[str | None] = mapped_column(Text)
    locale: Mapped[str] = mapped_column(Text, server_default="en")
    status: Mapped[str] = mapped_column(Text, server_default="ACTIVE")
    status_reason: Mapped[str | None] = mapped_column(Text)
    phone_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_demo: Mapped[bool] = mapped_column(Boolean, server_default="false")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class UserCapability(Base):
    """A marketplace role held by a user: WORKER or DEMAND."""

    __tablename__ = "user_capabilities"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    capability: Mapped[str] = mapped_column(Text, primary_key=True)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AdminRoleGrant(Base):
    """An admin role with its full grant/revoke history. Active = revoked_at IS NULL."""

    __tablename__ = "admin_role_grants"
    __table_args__ = (
        Index("uq_active_admin_role", "user_id", "role", unique=True, postgresql_where=text("revoked_at IS NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    role: Mapped[str] = mapped_column(Text)
    granted_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    reason: Mapped[str] = mapped_column(Text)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    revoke_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class OtpChallenge(Base):
    """One sign-in or step-up code. Only hashes are stored (DB §5.2)."""

    __tablename__ = "otp_challenges"
    __table_args__ = (
        Index("ix_otp_phone_created", "phone_hash", text("created_at DESC")),
        Index("ix_otp_email_created", "email", text("created_at DESC")),
        Index("ix_otp_purge", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)
    phone_hash: Mapped[bytes | None] = mapped_column(LargeBinary)  # NULL for email challenges
    email: Mapped[str | None] = mapped_column(Text)  # normalised lower-case; NULL for phone challenges
    code_hash: Mapped[bytes] = mapped_column(LargeBinary)  # HMAC(OTP_PEPPER, challenge_id || code)
    purpose: Mapped[str] = mapped_column(Text)  # SIGN_IN | REAUTH
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0")
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ip_hash: Mapped[bytes | None] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuthSession(Base):
    """A signed-in device: refresh-token rotation state (SAD §13.13). `id` is the JWT `sid`."""

    __tablename__ = "auth_sessions"
    __table_args__ = (
        Index("ix_sessions_user_active", "user_id", postgresql_where=text("revoked_at IS NULL")),
        Index("ix_sessions_purge", "absolute_expiry"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    current_hash: Mapped[bytes] = mapped_column(LargeBinary)  # SHA-256 of the current refresh secret
    previous_hash: Mapped[bytes | None] = mapped_column(LargeBinary)  # for reuse detection
    rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    user_agent: Mapped[str | None] = mapped_column(Text)
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    absolute_expiry: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recent_auth_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
