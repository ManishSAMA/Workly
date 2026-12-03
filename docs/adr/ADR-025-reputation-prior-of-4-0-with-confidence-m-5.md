# ADR-025: Reputation prior of 4.0 with confidence m = 5

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed (pending A-02)  
**Context:** The spec proposes prior 3.5; the report and its prototype test use 4.0. New workers must not be buried (SRCH-009).  
**Decision:** `prior = 4.0`, `m = 5`, stored in the match configuration (15.13).  
**Consequences:** Reproduces report Table 5.1; new workers start at 0.8 of the reputation component; tunable per config version during evaluation.  
**Alternatives:** 3.5 (more conservative toward new workers); platform-mean prior computed nightly (better statistically, harder to explain).
