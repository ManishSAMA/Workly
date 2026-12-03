"""SQLAlchemy ORM models for the workers module's PostgreSQL tables (DB §5).

The tables already exist: Alembic 0001_initial creates them from the DDL in DB §5.
Add one class per table here (inheriting app.infra.db.base.Base) when the module is built,
then register this file in app/infra/db/registry.py so Alembic autogenerate sees it.

Planned classes:
    WorkerProfile            -> worker_profiles
    WorkerTrade              -> worker_trades
    WorkerSkill              -> worker_skills
    WorkerAvailability       -> worker_availability
    WorkerUnavailableRange   -> worker_unavailable_ranges
    WorkerWorkHistory        -> worker_work_history
    PortfolioItem            -> portfolio_items
"""
