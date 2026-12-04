"""Async SQLAlchemy engine and session factory (SAD §10.7, ADR-015).

One engine per process, created at startup (main.lifespan / worker) and disposed at shutdown.
Pool: pool_size=5, max_overflow=5 per process -> 2 API processes x 10 = at most 20 connections.
"""

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings


def create_engine(url: str | None = None) -> AsyncEngine:
    """Create the process-wide async engine."""
    return create_async_engine(
        url or settings.database_url,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        # No pool_pre_ping: it costs an extra round trip on every checkout (about 360 ms against the
        # Singapore database from India). Recycling connections every 5 minutes retires them before the
        # pooler's idle timeout instead; a database restart can still fail one request per connection.
        pool_recycle=300,
    )


def create_sessionmaker(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    """Sessions do not expire objects on commit, so response projections can read them afterwards."""
    return async_sessionmaker(engine, expire_on_commit=False)


def get_sessionmaker(request: Request) -> async_sessionmaker[AsyncSession]:
    """Route dependency: the session factory created at startup (main.lifespan)."""
    sm: async_sessionmaker[AsyncSession] = request.app.state.sessionmaker
    return sm
