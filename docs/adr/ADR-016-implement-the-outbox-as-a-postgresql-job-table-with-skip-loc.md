# ADR-016: Implement the outbox as a PostgreSQL job table with SKIP LOCKED

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** ADR-004 requires reliable async side effects without a broker. The team needs the smallest moving parts.  
**Decision:** `background_jobs` table written in the business transaction; worker claims with `FOR UPDATE SKIP LOCKED`; leases, backoff, DEAD state and replay as in 10.8; scheduler leadership via advisory lock.  
**Consequences:** No Redis/Celery; queue state is inspectable with SQL; throughput ceiling far above MVP needs; table needs periodic purge.  
**Alternatives:** Celery + Redis; RQ; Dramatiq; FastAPI `BackgroundTasks` (lost on crash, not acceptable for QAS-03).
