"""Hiring module: Applications, offers, instant dispatch rounds, assignments and their full lifecycle.

Owns (PostgreSQL): applications, dispatch_rounds, offers, assignments, assignment_events.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         jobs, workers, reviews, safety, notifications, audit, identity, matching.
API routes:       /positions/{id}/applications|offers, /applications*, /offers*, /assignments* (except review)
                  (API §18).
Folder Structure: §6.3.9.
"""
