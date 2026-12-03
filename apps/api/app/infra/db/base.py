"""SQLAlchemy declarative base with Workly's constraint naming convention and common mixins.

Every ORM model in every module inherits from `Base`. The naming convention makes
constraint names predictable (pk_<table>, fk_<table>_<col>_<ref>, ...), which keeps
Alembic migrations stable (Folder Structure §14.3).
"""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, Integer, MetaData, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.ids import new_id

NAMING_CONVENTION = {
    "pk": "pk_%(table_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
}


class Base(DeclarativeBase):
    """Base class for every ORM model."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class IdMixin:
    """UUIDv7 primary key generated in Python (ADR-017)."""

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_id)


class TimestampMixin:
    """created_at / updated_at in UTC (DB §4.2). updated_at is set by the ORM on every update."""

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class VersionMixin:
    """Optimistic-concurrency counter (DB §4.2). Updates use WHERE version = :expected."""

    version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
