# ADR-024: Docker Compose on a single host for local, demo and staging

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed (pending A-06)  
**Context:** Two developers, a fixed demo date, and no budget requirement.  
**Decision:** One `docker-compose.yml` (Caddy, web, api, worker, db, MinIO) used locally and on a single VM for the public demo; managed services optional (23.12).  
**Consequences:** Identical environments, one command to start; single host is a single point of failure, accepted for a demo.  
**Alternatives:** Kubernetes (far too heavy); fully managed PaaS split across vendors (more accounts and configuration drift).
