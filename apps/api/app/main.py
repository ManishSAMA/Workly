"""FastAPI application factory.

Run:  uvicorn app.main:app --reload

create_app() wires, in order:
  1. lifespan     -> opens the PostgreSQL engine and MongoDB client at startup, closes them at shutdown
  2. middleware   -> body-size limit -> correlation ID -> security headers -> request logging
                     (SAD §11.12: the correlation ID must exist before anything logs, and the
                     size limit must run before the body is parsed)
  3. exceptions   -> AppError / validation / unexpected errors -> error envelope (API §6)
  4. routers      -> everything under /api/v1 (app/api_router.py)
Swagger UI is served at /api/v1/docs outside production only.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api_router import api_router
from app.core.config import settings
from app.core.errors import install_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import install_middleware
from app.infra.db.engine import create_engine, create_sessionmaker
from app.infra.mongo.client import create_client
from app.infra.otp import close_otp_senders


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Create shared connections once per process. Nothing connects until first use, so the
    API starts even if a database is still booting; /health/ready reports the real state."""
    app.state.db_engine = create_engine()
    app.state.sessionmaker = create_sessionmaker(app.state.db_engine)
    app.state.mongo_client = create_client(settings.mongo_uri)
    app.state.mongo_db = app.state.mongo_client[settings.mongo_db]
    yield
    await close_otp_senders()
    await app.state.mongo_client.close()
    await app.state.db_engine.dispose()


def create_app() -> FastAPI:
    """Build the FastAPI app. Tests call this to get a fresh instance."""
    configure_logging(settings.log_level, json_logs=settings.env in ("staging", "production"))
    docs = not settings.is_production
    app = FastAPI(
        title="Workly API",
        version=settings.app_version,
        description="Hyperlocal marketplace for skilled and semi-skilled workers. See docs/architecture/.",
        lifespan=lifespan,
        docs_url="/api/v1/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/v1/openapi.json" if docs else None,
    )
    install_middleware(app)
    install_exception_handlers(app)
    app.include_router(api_router, prefix="/api/v1")
    return app


app = create_app()
