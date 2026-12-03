# ADR-026: Use MongoDB for side-effect documents and telemetry, never inside business transactions

**Status:** Accepted · **Source:** Database Design v1.0 §2 (D-01 to D-05). Amends ADR-002.

| ID | Decision | Why |
|---|---|---|
| D-01 | PostgreSQL stays the **system of record** for every business fact: accounts, profiles, jobs, hiring, reviews, trust, consent, audit, the job queue. | These facts need multi-row transactions, foreign keys, row locks and PostGIS. SAD ADR-002, ADR-015 and ADR-016 already rely on them. Moving any of them to MongoDB would add complexity with no benefit. |
| D-02 | MongoDB holds **documents that are produced as a side effect, are high-volume or append-only, have a flexible or versioned shape, or expire on a timer**: notifications, notification preferences, voice extractions, match telemetry, product analytics events, daily metric rollups and per-minute API request stats. | These are naturally documents (nested arrays, provider-shaped JSON), are written far more often than they are joined, and mostly need automatic expiry, which MongoDB TTL indexes do with no cron code. Taking them out of PostgreSQL removes the busiest non-business write traffic from the transactional database. |
| D-03 | **No business transaction ever spans both databases.** A PostgreSQL transaction never waits on MongoDB. MongoDB writes happen either in a background-job handler that runs after the PostgreSQL commit, or as loss-tolerant telemetry. | Distributed transactions are the main source of complexity in a two-database design. With this rule, the existing outbox (`background_jobs`) gives at-least-once delivery to MongoDB, and unique keys in MongoDB make the handlers idempotent. |
| D-04 | Every MongoDB write is a **single-document** write. MongoDB multi-document transactions are not used. | Single-document writes are atomic in MongoDB. This lets the MVP run MongoDB as a single standalone server, with no replica set. |
| D-05 | Geospatial search stays in **PostGIS**. MongoDB stores no coordinates at all, so it has **no 2dsphere index**. | Candidate retrieval (SAD §15.9) joins location with trades, availability, reputation and blocks in one statement. Splitting that across stores would mean two queries and in-memory joins. Keeping coordinates out of MongoDB also keeps exact locations in one protected place (SAD §20.4, §20.11). |

**The one rule (DB §9.1):** PostgreSQL commits first. MongoDB follows. A MongoDB write that must
not be lost is driven by a `background_jobs` row created in the PostgreSQL transaction, and its
handler is idempotent.
