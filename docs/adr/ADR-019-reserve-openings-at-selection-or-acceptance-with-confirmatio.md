# ADR-019: Reserve openings at selection or acceptance, with confirmation deadlines

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** v0.1 §13.3 left the allocation point open and required it to prevent both overfilling and indefinite reservation.  
**Decision:** Reserve at selection/acceptance through a guarded `UPDATE`; pending reservations expire (15 min Instant, 48 h Project, 72 h Employment) and are released by a scheduled job.  
**Consequences:** Owners never see more people "selected" than openings; abandoned selections free up automatically.  
**Alternatives:** Reserve at confirmation (allows over-selection and disappointing confirmations); no expiry (openings locked forever).
