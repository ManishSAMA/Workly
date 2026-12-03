# ADR-008: Retrieve candidates with PostGIS and score in application code

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Local search needs geographic efficiency and testable, explainable ranking.  
**Decision:** Database hard retrieval/filtering followed by application component scoring.  
**Consequences:** Transparent weight tests and versioned explanations; data transfer/query shape require profiling.  
**Alternatives:** Entire score in SQL; external search engine; application retrieval of broad unfiltered data.
