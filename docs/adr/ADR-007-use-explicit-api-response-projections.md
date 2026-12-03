# ADR-007: Use explicit API response projections

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Profiles, jobs, reports, and assignments contain fields for different audiences.  
**Decision:** Separate public, owner, participant, and admin response models.  
**Consequences:** Additional mapping code; lower risk of accidental field disclosure.  
**Alternatives:** Serialize ORM entities directly; one unrestricted response filtered by frontend.
