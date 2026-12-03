"""Jobs module: Jobs, revisions, positions, job photos; publish, close, cancel, repost, expiry.

Owns (PostgreSQL): jobs, job_revisions, job_positions, job_media.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         catalog, demand, media, matching, notifications, audit.
API routes:       /jobs, /jobs/{id}, /jobs/{id}/publish|close|cancel|repost|dispatch|applications (API §16).
Folder Structure: §6.3.7.
"""
