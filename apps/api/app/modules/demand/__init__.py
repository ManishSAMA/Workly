"""Demand module: The hiring side's profile (household or business).

Owns (PostgreSQL): demand_profiles.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         catalog.
API routes:       /demand/profile (API §15).
Folder Structure: §6.3.6.
"""
