"""Audit module: Append-only audit log for privileged actions.

Owns (PostgreSQL): audit_logs.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         none.
API routes:       none (read through /admin/audit-logs) (API §-).
Folder Structure: §6.3.15.
"""
