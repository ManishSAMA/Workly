"""Privacy module: Consent records, data export, account deletion requests.

Owns (PostgreSQL): consent_records, privacy_requests.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         identity, workers, jobs, hiring, reviews, notifications, audit.
API routes:       /privacy/consents, /privacy/requests*, /me/deletion-requests* (API §23, 10.12).
Folder Structure: §6.3.14.
"""
