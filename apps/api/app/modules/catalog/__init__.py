"""Catalog module: Read-only reference data: trades, skills, localities.

Owns (PostgreSQL): trades, skills, localities.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         none.
API routes:       /catalog/trades, /catalog/skills, /catalog/localities (API §11).
Folder Structure: §6.3.2.
"""
