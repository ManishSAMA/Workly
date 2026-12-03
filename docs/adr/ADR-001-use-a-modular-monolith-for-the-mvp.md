# ADR-001: Use a modular monolith for the MVP

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** A small team must deliver reliable core workflows quickly. Hiring requires strong transactional consistency.  
**Decision:** One FastAPI deployment with explicit domain modules and a same-code background worker.  
**Consequences:** Faster delivery and simpler operations; shared runtime and database require disciplined boundaries and testing.  
**Alternatives:** Microservices; serverless function-per-endpoint.  
**Revisit when:** Independent scaling/team ownership or isolation needs are measured.
