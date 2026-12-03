# ADR-009: Treat voice extraction as unconfirmed input

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Speech/LLM output can be inaccurate and provider dependent.  
**Decision:** Asynchronous extraction, strict schema validation, user review, and manual fallback.  
**Consequences:** Extra review UI/job state; prevents silent publication of fabricated fields.  
**Alternatives:** Direct provider-to-profile writes; synchronous voice requests.
