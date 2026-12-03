# ADR-004: Use a transactional outbox and persisted background jobs

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Business commits and asynchronous work must not diverge after process failure.  
**Decision:** Write outbox rows in business transactions and process persisted jobs idempotently.  
**Consequences:** Reliable recovery without a broker initially; polling, job cleanup, and duplicate handling require engineering.  
**Alternatives:** Fire-and-forget tasks; dual writes to broker/database; dedicated broker from day one.
