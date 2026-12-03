"""Matching module: Worker search, job feed ranking, match explanations, match configuration versions, match
telemetry.

Owns (PostgreSQL): match_configs.
Owns (MongoDB):    match_events.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         workers, jobs, reviews, verification, safety (read-only).
API routes:       /workers/search, /workers/{user_id}, /matching/preview, /matching/explanations/* (API §17).
Folder Structure: §6.3.8.
"""
