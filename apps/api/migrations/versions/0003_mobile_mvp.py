"""Two-app Android MVP: email auth, dynamic job form, start handshake, service forms.

What changes:
  1. `users`: nullable unique `email` + `email_verified_at`; the "one contact channel" CHECK now
     accepts phone OR email (unless DELETED). `otp_challenges.email` lets an OTP be requested for
     an email address; `phone_hash` becomes nullable (email-only users get a synthetic
     HMAC("mailto:"+email) hash so the unique index and rate limits keep working).
  2. `jobs`: `issue_category`, `checklist` (JSONB) and `before_photo_media_id` for the dynamic
     service-request form in the client app.
  3. `assignments`: the start-job handshake (`start_code_hash` + `start_code_plain` + `qr_token`,
     client-only), the worker's after-photo / completion note / offline payment confirmation, and
     the client's verification timestamp. `origin` gains 'DIRECT' for the on-duty feed accept.
  4. `service_forms`: per-trade issue categories and checklist options for the dynamic form.
Why:           Two-phone Android MVP (client + worker), 2026-12-04.
Phase:         expand.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ---------------------------------------------------------------- 1. email auth
    op.execute("ALTER TABLE users ADD COLUMN email TEXT, ADD COLUMN email_verified_at TIMESTAMPTZ")
    op.execute("CREATE UNIQUE INDEX uq_users_email ON users(lower(email)) WHERE email IS NOT NULL")
    op.execute("ALTER TABLE users DROP CONSTRAINT phone_present_unless_deleted")
    op.execute(
        "ALTER TABLE users ADD CONSTRAINT contact_present_unless_deleted "
        "CHECK (status = 'DELETED' OR phone_e164 IS NOT NULL OR email IS NOT NULL)"
    )

    op.execute("ALTER TABLE otp_challenges ALTER COLUMN phone_hash DROP NOT NULL")
    op.execute("ALTER TABLE otp_challenges ADD COLUMN email TEXT")
    op.execute("CREATE INDEX ix_otp_email_created ON otp_challenges(email, created_at DESC)")

    # ---------------------------------------------------------------- 2. dynamic job form
    op.execute("ALTER TABLE jobs ADD COLUMN issue_category TEXT")
    op.execute("ALTER TABLE jobs ADD COLUMN checklist JSONB NOT NULL DEFAULT '[]'")
    op.execute("ALTER TABLE jobs ADD COLUMN before_photo_media_id UUID REFERENCES media_objects(id)")
    op.execute(
        "CREATE INDEX ix_jobs_open_instant ON jobs(demand_type, status) "
        "WHERE demand_type = 'INSTANT' AND status = 'OPEN'"
    )

    # ---------------------------------------------------------------- 3. start handshake + completion
    op.execute(
        "ALTER TABLE assignments ADD COLUMN start_code_hash BYTEA, "
        "ADD COLUMN start_code_plain TEXT, "
        "ADD COLUMN qr_token TEXT, "
        "ADD COLUMN after_photo_media_id UUID REFERENCES media_objects(id), "
        "ADD COLUMN completion_note TEXT, "
        "ADD COLUMN offline_payment_confirmed_at TIMESTAMPTZ, "
        "ADD COLUMN client_verified_at TIMESTAMPTZ"
    )
    op.execute("CREATE UNIQUE INDEX uq_assignments_qr ON assignments(qr_token) WHERE qr_token IS NOT NULL")
    op.execute("ALTER TABLE assignments DROP CONSTRAINT assignments_origin_check")
    op.execute(
        "ALTER TABLE assignments ADD CONSTRAINT assignments_origin_check "
        "CHECK (origin IN ('APPLICATION','OFFER','DISPATCH','DIRECT'))"
    )
    op.execute("ALTER TABLE assignments DROP CONSTRAINT origin_ref")
    op.execute(
        "ALTER TABLE assignments ADD CONSTRAINT origin_ref CHECK ("
        "   (origin = 'APPLICATION' AND application_id IS NOT NULL)"
        "OR (origin IN ('OFFER','DISPATCH') AND offer_id IS NOT NULL)"
        "OR origin = 'DIRECT')"
    )

    # ---------------------------------------------------------------- 4. service forms
    op.execute("""
    CREATE TABLE service_forms (
      trade_code        TEXT PRIMARY KEY REFERENCES trades(code),
      issue_categories  JSONB NOT NULL DEFAULT '[]',   -- [{"code":"pipe_leakage","label":"Pipe Leakage"}, ...]
      checklist_options JSONB NOT NULL DEFAULT '[]',   -- [{"code":"single_pipe","label":"Single pipe issue"}, ...]
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
    )""")
    op.execute("""
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'workly_app') THEN
        GRANT SELECT ON service_forms TO workly_app;
      END IF;
    END $$""")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS service_forms")
    op.execute("ALTER TABLE assignments DROP CONSTRAINT IF EXISTS origin_ref")
    op.execute(
        "ALTER TABLE assignments ADD CONSTRAINT origin_ref CHECK ("
        "   (origin = 'APPLICATION' AND application_id IS NOT NULL)"
        "OR (origin IN ('OFFER','DISPATCH') AND offer_id IS NOT NULL))"
    )
    op.execute("ALTER TABLE assignments DROP CONSTRAINT IF EXISTS assignments_origin_check")
    op.execute(
        "ALTER TABLE assignments ADD CONSTRAINT assignments_origin_check "
        "CHECK (origin IN ('APPLICATION','OFFER','DISPATCH'))"
    )
    op.execute("DROP INDEX IF EXISTS uq_assignments_qr")
    op.execute(
        "ALTER TABLE assignments DROP COLUMN IF EXISTS client_verified_at, "
        "DROP COLUMN IF EXISTS offline_payment_confirmed_at, DROP COLUMN IF EXISTS completion_note, "
        "DROP COLUMN IF EXISTS after_photo_media_id, DROP COLUMN IF EXISTS qr_token, "
        "DROP COLUMN IF EXISTS start_code_plain, DROP COLUMN IF EXISTS start_code_hash"
    )
    op.execute("DROP INDEX IF EXISTS ix_jobs_open_instant")
    op.execute(
        "ALTER TABLE jobs DROP COLUMN IF EXISTS before_photo_media_id, "
        "DROP COLUMN IF EXISTS checklist, DROP COLUMN IF EXISTS issue_category"
    )
    op.execute("DROP INDEX IF EXISTS ix_otp_email_created")
    op.execute("ALTER TABLE otp_challenges DROP COLUMN IF EXISTS email")
    op.execute("ALTER TABLE otp_challenges ALTER COLUMN phone_hash SET NOT NULL")
    op.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS contact_present_unless_deleted")
    op.execute(
        "ALTER TABLE users ADD CONSTRAINT phone_present_unless_deleted "
        "CHECK (status = 'DELETED' OR phone_e164 IS NOT NULL)"
    )
    op.execute("DROP INDEX IF EXISTS uq_users_email")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS email_verified_at, DROP COLUMN IF EXISTS email")
