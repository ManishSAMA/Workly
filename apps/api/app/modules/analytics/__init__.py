"""Analytics module: Product events, daily metric rollups, per-minute API request stats.

Owns (PostgreSQL): none.
Owns (MongoDB):    product_events, daily_metrics, api_request_stats.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         none.
API routes:       /analytics/events (API §24).
Folder Structure: §6.3.16.
"""
