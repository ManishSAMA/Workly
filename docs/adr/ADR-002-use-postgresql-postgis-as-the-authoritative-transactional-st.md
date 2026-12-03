# ADR-002: Use PostgreSQL/PostGIS as the authoritative transactional store

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Workly needs relational transactions and geographic discovery.  
**Decision:** PostgreSQL owns core business data and PostGIS supports location retrieval.  
**Consequences:** One consistency/recovery model; database capacity and query tuning become central operational concerns.  
**Alternatives:** Separate document database plus search index; dedicated geospatial service.
