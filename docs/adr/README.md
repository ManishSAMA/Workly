# Architecture Decision Records

One file per decision, numbered in order and never renumbered. A reversed decision gets a new ADR
that marks the old one "Superseded by ADR-0NN" (Folder Structure §14.6). ADR-001 to ADR-025 are
copied from SAD v0.2 §28; ADR-026 from Database Design v1.0.

| ADR | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-use-a-modular-monolith-for-the-mvp.md) | Use a modular monolith for the MVP | Accepted |
| [ADR-002](ADR-002-use-postgresql-postgis-as-the-authoritative-transactional-st.md) | Use PostgreSQL/PostGIS as the authoritative transactional store | Accepted |
| [ADR-003](ADR-003-keep-core-commands-synchronous-and-side-effects-asynchronous.md) | Keep core commands synchronous and side effects asynchronous | Accepted |
| [ADR-004](ADR-004-use-a-transactional-outbox-and-persisted-background-jobs.md) | Use a transactional outbox and persisted background jobs | Accepted |
| [ADR-005](ADR-005-use-short-lived-access-jwts-with-rotating-refresh-sessions.md) | Use short-lived access JWTs with rotating refresh sessions | Accepted |
| [ADR-006](ADR-006-enforce-object-level-domain-authorization-on-the-server.md) | Enforce object-level domain authorization on the server | Accepted |
| [ADR-007](ADR-007-use-explicit-api-response-projections.md) | Use explicit API response projections | Accepted |
| [ADR-008](ADR-008-retrieve-candidates-with-postgis-and-score-in-application-co.md) | Retrieve candidates with PostGIS and score in application code | Accepted |
| [ADR-009](ADR-009-treat-voice-extraction-as-unconfirmed-input.md) | Treat voice extraction as unconfirmed input | Accepted |
| [ADR-010](ADR-010-keep-verification-reputation-and-moderation-separate.md) | Keep verification, reputation, and moderation separate | Accepted |
| [ADR-011](ADR-011-use-database-backed-media-references-and-a-storage-adapter.md) | Use database-backed media references and a storage adapter | Accepted |
| [ADR-012](ADR-012-use-same-origin-edge-routing-for-web-and-api-where-practical.md) | Use same-origin edge routing for web and API where practical | Accepted |
| [ADR-013](ADR-013-version-matching-configuration-and-job-terms.md) | Version matching configuration and job terms | Accepted |
| [ADR-014](ADR-014-keep-payments-and-live-verification-outside-the-mvp-dependen.md) | Keep payments and live verification outside the MVP dependency graph | Accepted |
| [ADR-015](ADR-015-use-sqlalchemy-2-0-async-with-asyncpg-geoalchemy2-and-alembi.md) | Use SQLAlchemy 2.0 async with asyncpg, GeoAlchemy2 and Alembic | Accepted |
| [ADR-016](ADR-016-implement-the-outbox-as-a-postgresql-job-table-with-skip-loc.md) | Implement the outbox as a PostgreSQL job table with SKIP LOCKED | Accepted |
| [ADR-017](ADR-017-uuidv7-identifiers-and-integer-paise-for-money.md) | UUIDv7 identifiers and integer paise for money | Accepted |
| [ADR-018](ADR-018-instant-dispatch-assigns-the-first-of-the-top-five-to-accept.md) | Instant dispatch assigns the first of the top five to accept | Accepted |
| [ADR-019](ADR-019-reserve-openings-at-selection-or-acceptance-with-confirmatio.md) | Reserve openings at selection or acceptance, with confirmation deadlines | Accepted |
| [ADR-020](ADR-020-local-whisper-transcription-with-a-pluggable-field-extractor.md) | Local Whisper transcription with a pluggable field extractor | Accepted |
| [ADR-021](ADR-021-mock-otp-sender-in-the-mvp-behind-the-otpsender-adapter.md) | Mock OTP sender in the MVP behind the OtpSender adapter | Accepted |
| [ADR-022](ADR-022-next-js-app-router-tailwind-css-and-motion-for-the-responsiv.md) | Next.js App Router, Tailwind CSS and Motion for the responsive, animated UI | Accepted |
| [ADR-023](ADR-023-access-token-in-memory-refresh-token-in-an-httponly-path-sco.md) | Access token in memory, refresh token in an HttpOnly path-scoped cookie | Accepted |
| [ADR-024](ADR-024-docker-compose-on-a-single-host-for-local-demo-and-staging.md) | Docker Compose on a single host for local, demo and staging | Accepted |
| [ADR-025](ADR-025-reputation-prior-of-4-0-with-confidence-m-5.md) | Reputation prior of 4.0 with confidence m = 5 | Accepted |
| [ADR-026](ADR-026-mongodb-for-side-effect-documents.md) | Use MongoDB for side-effect documents and telemetry, never inside business transactions | Accepted |
