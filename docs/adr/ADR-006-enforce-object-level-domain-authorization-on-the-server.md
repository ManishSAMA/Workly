# ADR-006: Enforce object-level domain authorization on the server

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Marketplace users and admins access overlapping resources with different visibility.  
**Decision:** Combine capability/permission policies with ownership, participation, and state checks in use cases.  
**Consequences:** More explicit policy code and testing; significantly reduced cross-user exposure risk.  
**Alternatives:** Role checks only; frontend-controlled visibility.
