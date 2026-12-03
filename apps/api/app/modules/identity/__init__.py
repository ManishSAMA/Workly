"""Identity module: Accounts, phone OTP sign-in, sessions, capabilities (worker, demand) and admin roles.

Owns (PostgreSQL): users, user_capabilities, admin_role_grants, otp_challenges, auth_sessions.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         demand (create_default_profile, has_profile), verification (record_phone_verified),
                  privacy (pending_consents, deletion_scheduled_for), workers (has_worker_profile),
                  audit, notifications. The read-only calls for /me are needed by API §10.2/§10.5 but
                  are not drawn in SAD §9.6; see README "Deviations".
API routes:       /auth/*, /me, /me/capabilities/*, /me/sessions/*, /me/deactivation (API §10).
Folder Structure: §6.3.1.
"""
