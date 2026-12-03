# ADR-003: Keep core commands synchronous and side effects asynchronous

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Users need immediate authoritative hiring outcomes, while voice/notifications can be slow or unreliable.  
**Decision:** REST commands commit core state synchronously; outbox jobs handle side effects.  
**Consequences:** Clear response semantics and resilient side effects; clients must handle pending async states.  
**Alternatives:** Fully synchronous request orchestration; fully asynchronous command processing.
