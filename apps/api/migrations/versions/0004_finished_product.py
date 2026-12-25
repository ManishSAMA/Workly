"""Notification preferences, and locked-down new tables on Supabase.

What changes:
  1. `notification_preferences`: which optional notification groups a user switched off. A user
     without a row gets everything.
  2. On Supabase, row level security for `service_forms` (added in 0003 without it) and for the new
     table. Supabase gives its public `anon` role access to new tables by default, and only the API
     may touch ours.
Why:           Finished-product release, 2026-12-25.
Phase:         expand.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE notification_preferences (
      user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      muted_groups TEXT[] NOT NULL DEFAULT '{}'
                   CHECK (muted_groups <@ ARRAY['APPLICATIONS','REVIEWS','JOB_CLOSING']),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )""")
    op.execute("""
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        ALTER TABLE service_forms ENABLE ROW LEVEL SECURITY;
        ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
        REVOKE ALL ON service_forms, notification_preferences FROM anon, authenticated;
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workly_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON notification_preferences TO workly_app;
      END IF;
    END $$""")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS notification_preferences")
