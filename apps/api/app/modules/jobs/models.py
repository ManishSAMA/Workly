"""SQLAlchemy ORM models for the jobs module's PostgreSQL tables (DB §5).

The tables already exist: Alembic 0001_initial creates them from the DDL in DB §5.
Add one class per table here (inheriting app.infra.db.base.Base) when the module is built,
then register this file in app/infra/db/registry.py so Alembic autogenerate sees it.

Planned classes:
    Job                      -> jobs
    JobRevision              -> job_revisions
    JobPosition              -> job_positions
    JobMedia                 -> job_media
"""
