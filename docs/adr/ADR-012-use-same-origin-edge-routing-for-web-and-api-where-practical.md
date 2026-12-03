# ADR-012: Use same-origin edge routing for web and API where practical

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Browser session security and CORS complexity matter for the web MVP.  
**Decision:** Route web and `/api/*` through one public origin to Next.js and FastAPI respectively.  
**Consequences:** Simpler cookie/origin policy; reverse-proxy correctness becomes deployment-critical.  
**Alternatives:** Separate API origin with cross-origin credential configuration.
