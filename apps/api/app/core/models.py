"""ORM models for platform tables owned by core (FS-D08): idempotency_records, rate_limit_counters.

The tables themselves are created by Alembic 0001_initial (DB §5.12). These classes let
core/idempotency.py and core/ratelimit.py query them.
"""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, Index, Integer, LargeBinary, SmallInteger, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.infra.db.base import Base


class IdempotencyRecord(Base):
    """A stored response for one (user, Idempotency-Key) pair; kept 24 h."""

    __tablename__ = "idempotency_records"
    __table_args__ = (Index("ix_idem_expiry", "expires_at"),)

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    key: Mapped[str] = mapped_column(Text, primary_key=True)
    operation: Mapped[str] = mapped_column(Text)
    request_hash: Mapped[bytes] = mapped_column(LargeBinary)
    response_status: Mapped[int | None] = mapped_column(SmallInteger)
    response_body: Mapped[dict | None] = mapped_column(JSONB)
    resource_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RateLimitCounter(Base):
    """Request count for one bucket in one fixed time window."""

    __tablename__ = "rate_limit_counters"
    __table_args__ = (Index("ix_ratelimit_window", "window_start"),)

    bucket_key: Mapped[str] = mapped_column(Text, primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    count: Mapped[int] = mapped_column(Integer)
