"""Voice module: Voice-assisted onboarding: start extraction, poll status, confirm, abandon.

Owns (PostgreSQL): none.
Owns (MongoDB):    voice_extractions.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         media, workers, catalog.
API routes:       /worker/voice-extractions* (API §14).
Folder Structure: §6.3.5.
"""
