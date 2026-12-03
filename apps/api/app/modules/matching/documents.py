"""Pydantic models of the matching module's MongoDB documents (DB §6, FS-D07).

The model, not the caller, decides which fields are stored. See DB §14.3 for the
NotificationDoc example to copy. Validators live in app/infra/mongo/collections.py.

Planned classes:
    MatchEventDoc                -> match_events
"""
