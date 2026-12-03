# ADR-018: Instant dispatch assigns the first of the top five to accept

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed (pending confirmation, Appendix A-01)  
**Context:** The report specifies first-accept dispatch; the spec specifies customer selection. Urgent work values speed.  
**Decision:** Offer to the top 5 ranked workers for 10 minutes; first acceptance creates a `CONFIRMED` assignment via the atomic reservation; one radius widening (×1.5); then fall back to the ranked list and customer selection.  
**Consequences:** Fast fills; requires race-safe acceptance (13.7) and clear UI copy that accepting means being hired.  
**Alternatives:** Customer selection only; timed auto-select of the highest-scoring respondent.
