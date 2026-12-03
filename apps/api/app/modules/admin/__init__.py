"""Admin module: The admin API. Owns no data; every action calls another module's public.py and then audit.record.

Owns (PostgreSQL): none.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         every module's public.py, audit.
API routes:       /admin/* (sub-routers per area) (API §25).
Folder Structure: §6.3.17.
"""
