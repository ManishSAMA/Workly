"""Verification module: Mock verification records and trust badges (labelled DEMO in the MVP).

Owns (PostgreSQL): verification_records.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         notifications, audit.
API routes:       /me/verifications, /verification/{kind}/start (API §20).
Folder Structure: §6.3.11.
"""
