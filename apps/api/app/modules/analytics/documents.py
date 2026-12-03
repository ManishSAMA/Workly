"""Pydantic models of the analytics module's MongoDB documents (DB §6, FS-D07).

The model, not the caller, decides which fields are stored. See DB §14.3 for the
NotificationDoc example to copy. Validators live in app/infra/mongo/collections.py.

Planned classes:
    ProductEventDoc              -> product_events
    DailyMetricsDoc              -> daily_metrics
    ApiRequestStatsDoc           -> api_request_stats
"""
