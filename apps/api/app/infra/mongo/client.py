"""One AsyncMongoClient per process, created at startup and closed at shutdown (DB §14.2).

The client keeps its own connection pool, so it must be shared, never created per request.
"""

from fastapi import Request
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase


def create_client(uri: str) -> AsyncMongoClient:
    """Build the shared client with Workly's options."""
    return AsyncMongoClient(
        uri,
        uuidRepresentation="standard",  # Python uuid.UUID <-> BSON Binary subtype 4 (D-06)
        tz_aware=True,  # dates come back as timezone-aware UTC datetimes
        serverSelectionTimeoutMS=2000,  # fail fast; callers decide whether that is fatal (DB §15.3)
        maxPoolSize=20,
        appname="workly-api",
    )


def get_mongo(request: Request) -> AsyncDatabase:
    """FastAPI dependency: the shared `workly` database handle."""
    return request.app.state.mongo_db
