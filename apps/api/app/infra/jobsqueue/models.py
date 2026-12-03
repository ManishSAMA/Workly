"""ORM model for background_jobs (DB §5.12, FS-D08). The table is created by Alembic 0001."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, Index, SmallInteger, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.ids import new_id
from app.infra.db.base import Base


class BackgroundJob(Base):
    """One unit of asynchronous work. Status: PENDING -> RUNNING -> SUCCEEDED | RETRY | DEAD."""

    __tablename__ = "background_jobs"
    # Same indexes as DB §5.12, declared here so Alembic autogenerate sees no drift.
    __table_args__ = (
        Index(
            "ix_jobs_claim",
            "queue",
            text("priority DESC"),
            "run_at",
            postgresql_where=text("status IN ('PENDING','RETRY')"),
        ),
        Index("ix_jobs_leases", "locked_until", postgresql_where=text("status = 'RUNNING'")),
        Index("ix_jobs_finished", "finished_at", postgresql_where=text("status IN ('SUCCEEDED','DEAD')")),
        Index(
            "uq_jobs_dedupe",
            "job_type",
            "dedupe_key",
            unique=True,
            postgresql_where=text("dedupe_key IS NOT NULL AND status IN ('PENDING','RETRY','RUNNING')"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)
    queue: Mapped[str] = mapped_column(Text, default="default")  # 'default' | 'voice'
    job_type: Mapped[str] = mapped_column(Text)  # '<module>.<verb>'
    payload: Mapped[dict] = mapped_column(JSONB)
    payload_version: Mapped[int] = mapped_column(SmallInteger, default=1)
    status: Mapped[str] = mapped_column(Text, default="PENDING")
    priority: Mapped[int] = mapped_column(SmallInteger, default=0)
    attempts: Mapped[int] = mapped_column(SmallInteger, default=0)
    max_attempts: Mapped[int] = mapped_column(SmallInteger, default=5)
    run_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    locked_by: Mapped[str | None] = mapped_column(Text)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    dedupe_key: Mapped[str | None] = mapped_column(Text)
    last_error_code: Mapped[str | None] = mapped_column(Text)
    correlation_id: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
