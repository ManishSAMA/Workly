"""UUIDv7 identifiers (SAD ADR-017): time-ordered, so B-tree indexes stay compact."""

import uuid

import uuid6


def new_id() -> uuid.UUID:
    """Return a new UUIDv7 as a standard uuid.UUID."""
    return uuid.UUID(str(uuid6.uuid7()))
