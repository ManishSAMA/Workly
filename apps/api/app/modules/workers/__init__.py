"""Workers module: Worker profile, trades and skills, availability and available-now, unavailable ranges,
portfolio, self-declared work history.

Owns (PostgreSQL): worker_profiles, worker_trades, worker_skills, worker_availability,
                   worker_unavailable_ranges, worker_work_history, portfolio_items.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         catalog, media, verification, reviews.
API routes:       /worker/profile*, /worker/availability, /worker/unavailable-ranges, /worker/portfolio*,
                  /worker/work-history* (API §13).
Folder Structure: §6.3.4.
"""
