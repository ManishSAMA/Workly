"""Alembic environment: runs migrations with the async engine (ADR-015).

- The URL comes from Settings (DATABASE_MIGRATE_URL, else DATABASE_URL), never from alembic.ini.
- target_metadata comes from app.infra.db.registry, which imports every models.py, so
  `alembic revision --autogenerate` sees every ORM model.
- include_object() makes autogenerate ignore tables that exist in the database but have
  no ORM class yet (they were created from SQL in 0001_initial). Without it, autogenerate
  would propose dropping them.
- PostGIS's own tables (spatial_ref_sys) are always ignored.
"""

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import settings
from app.infra.db.registry import metadata

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = metadata


def include_object(obj, name, type_, reflected, compare_to):  # noqa: ANN001
    """Only compare objects that have an ORM model; skip PostGIS internals."""
    if type_ == "table" and (name == "spatial_ref_sys" or (reflected and compare_to is None)):
        return False
    return True


def run_migrations_offline() -> None:
    """Emit SQL to stdout instead of connecting (alembic upgrade head --sql)."""
    context.configure(
        url=settings.effective_migrate_url,
        target_metadata=target_metadata,
        literal_binds=True,
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def _run_sync(connection) -> None:  # noqa: ANN001
    context.configure(connection=connection, target_metadata=target_metadata, include_object=include_object)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    engine = create_async_engine(settings.effective_migrate_url)
    async with engine.connect() as connection:
        await connection.run_sync(_run_sync)
    await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
