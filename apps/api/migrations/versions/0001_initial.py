"""Initial schema: every PostgreSQL table in Database Design §5.

What changes:  creates the extensions and all 42 tables, indexes and constraints, then grants
               the workly_app role its privileges (DB §12.1).
Why:           DB v1.0 §5, §12.1; SAD ADR-002, ADR-015.
Phase:         expand.

The DDL lives in migrations/sql/0001_initial.sql, copied verbatim from the design document,
so the database matches the document line for line. ORM classes are added to each module's
models.py as the module is built; env.py ignores tables that have no ORM class yet.

Revision ID: 0001
Revises:
Create Date: 2026-12-02
"""

from collections.abc import Sequence
from pathlib import Path

from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SQL_FILE = Path(__file__).resolve().parents[1] / "sql" / "0001_initial.sql"

TABLES_IN_CREATION_ORDER = [
    "users",
    "user_capabilities",
    "admin_role_grants",
    "otp_challenges",
    "auth_sessions",
    "trades",
    "skills",
    "localities",
    "media_objects",
    "worker_profiles",
    "worker_trades",
    "worker_skills",
    "worker_availability",
    "worker_unavailable_ranges",
    "worker_work_history",
    "demand_profiles",
    "jobs",
    "job_revisions",
    "job_positions",
    "job_media",
    "applications",
    "dispatch_rounds",
    "offers",
    "assignments",
    "assignment_events",
    "portfolio_items",
    "match_configs",
    "verification_records",
    "review_rights",
    "reviews",
    "review_scores",
    "review_responses",
    "reputation_aggregates",
    "blocks",
    "reports",
    "report_notes",
    "consent_records",
    "privacy_requests",
    "audit_logs",
    "background_jobs",
    "idempotency_records",
    "rate_limit_counters",
]


def split_sql(script: str) -> list[str]:
    """Split a DDL script into statements: drop `--` comments, then split on `;`.

    Good enough for 0001_initial.sql, which has no functions ($$ bodies) and no `;` or `--`
    inside string literals. Do not reuse it for arbitrary SQL.
    """
    lines = [line.split("--", 1)[0] for line in script.splitlines()]
    return [stmt.strip() for stmt in "\n".join(lines).split(";") if stmt.strip()]


def upgrade() -> None:
    # Extensions are normally created by infra/db/init/01-init.sql; repeated here so a bare
    # database (CI) also works. IF NOT EXISTS makes this a no-op when they already exist.
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    # asyncpg cannot run several statements in one call, so run them one by one.
    for statement in split_sql(SQL_FILE.read_text(encoding="utf-8")):
        op.execute(statement)

    # Grant the app role its privileges, only if the role exists (it does in Docker; CI may skip it).
    op.execute("""
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workly_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO workly_app;
        -- Append-only tables: read and insert only (DB §12.1).
        REVOKE UPDATE, DELETE ON audit_logs, assignment_events, consent_records, job_revisions FROM workly_app;
        GRANT SELECT ON alembic_version TO workly_app;
      END IF;
    END $$;
    """)


def downgrade() -> None:
    # Drop in reverse creation order so foreign keys never block a drop. Extensions stay.
    for table in reversed(TABLES_IN_CREATION_ORDER):
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE")
