"""MVP on Supabase: in-app notifications in PostgreSQL, profile links on media, row-level security.

What changes:
  1. `notifications` table. The MVP keeps notifications in PostgreSQL (Supabase) instead of
     MongoDB, so the whole app runs on one database.
  2. `media_objects.worker_profile_id` / `demand_profile_id`: every uploaded picture points to
     the worker (employee) or hirer (client) profile it belongs to, as a real foreign key.
  3. Row-level security ON for every table in `public`, with no policies. Supabase exposes the
     `public` schema through its auto-generated REST API to the `anon` and `authenticated`
     roles; with RLS on and no policy those roles see nothing. The backend connects as the
     table owner, which RLS does not restrict, so the API itself is unaffected.
Why:           Decisions of 2026-12-03 (Supabase for database and storage; picture ownership).
Phase:         expand.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-03
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE notifications (
      id          UUID PRIMARY KEY,
      user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind        TEXT NOT NULL CHECK (char_length(kind) <= 60),     -- 'OFFER_RECEIVED', 'OFFER_ACCEPTED', ...
      title       TEXT NOT NULL CHECK (char_length(title) <= 140),
      body        TEXT CHECK (char_length(body) <= 500),
      data        JSONB NOT NULL DEFAULT '{}',                        -- ids the UI links to (job_id, offer_id, ...)
      read_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )""")
    op.execute("CREATE INDEX ix_notifications_user ON notifications(user_id, created_at DESC)")
    op.execute("CREATE INDEX ix_notifications_unread ON notifications(user_id) WHERE read_at IS NULL")

    op.execute("""
    ALTER TABLE media_objects
      ADD COLUMN worker_profile_id UUID REFERENCES worker_profiles(id),
      ADD COLUMN demand_profile_id UUID REFERENCES demand_profiles(id)""")
    op.execute(
        "CREATE INDEX ix_media_worker_profile ON media_objects(worker_profile_id) WHERE worker_profile_id IS NOT NULL"
    )
    op.execute(
        "CREATE INDEX ix_media_demand_profile ON media_objects(demand_profile_id) WHERE demand_profile_id IS NOT NULL"
    )

    # Only on Supabase (the `anon` role exists there). In the Docker stack the API connects as
    # workly_app, which is not the owner, so RLS without policies would lock it out.
    # spatial_ref_sys belongs to the PostGIS extension (owned by another role on Supabase): skip it.
    op.execute("""
    DO $$
    DECLARE t text;
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys' LOOP
          EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        END LOOP;
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workly_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO workly_app;
      END IF;
    END $$""")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_media_demand_profile")
    op.execute("DROP INDEX IF EXISTS ix_media_worker_profile")
    op.execute(
        "ALTER TABLE media_objects DROP COLUMN IF EXISTS demand_profile_id, DROP COLUMN IF EXISTS worker_profile_id"
    )
    op.execute("DROP TABLE IF EXISTS notifications")
