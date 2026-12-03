# ADR-011: Use database-backed media references and a storage adapter

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Media ownership/moderation belongs to Workly, but binary storage may change providers.  
**Decision:** Store generated object references and metadata in PostgreSQL; access binaries through an adapter.  
**Consequences:** Provider portability and controlled authorization; deletion/reconciliation jobs required.  
**Alternatives:** Public permanent URLs stored as domain truth; binary blobs in transactional tables.
