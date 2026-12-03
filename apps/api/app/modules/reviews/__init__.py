"""Reviews module: Review rights, blind double reviews, responses, reputation aggregates.

Owns (PostgreSQL): review_rights, reviews, review_scores, review_responses, reputation_aggregates.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         hiring, notifications, audit.
API routes:       /assignments/{id}/review, /reviews/{id}/response, /users/{id}/reviews (API §19).
Folder Structure: §6.3.10.
"""
