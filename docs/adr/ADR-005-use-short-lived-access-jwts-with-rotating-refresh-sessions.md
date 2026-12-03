# ADR-005: Use short-lived access JWTs with rotating refresh sessions

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** APIs benefit from stateless token verification, but account suspension and token theft require revocation.  
**Decision:** Short-lived access JWTs, persisted refresh sessions, rotation, and sensitive-operation current-state checks.  
**Consequences:** Balanced performance/control; refresh storage and reuse detection are required.  
**Alternatives:** Long-lived JWT only; database session lookup for every request.
