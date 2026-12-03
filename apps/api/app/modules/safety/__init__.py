"""Safety module: Blocks between users, reports, report notes and statements.

Owns (PostgreSQL): blocks, reports, report_notes.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         notifications, audit.
API routes:       /blocks*, /reports* (API §21).
Folder Structure: §6.3.12.
"""
