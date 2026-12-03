# ADR-010: Keep verification, reputation, and moderation separate

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Identity, skill, reviews, and safety outcomes have different evidence and ownership.  
**Decision:** Separate modules/records and display signals rather than one mutable trust flag.  
**Consequences:** More concepts and joins/projections; clearer claims, revocation, and policy handling.  
**Alternatives:** One `trust_score` or `verified` field.
