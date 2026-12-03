# ADR-015: Use SQLAlchemy 2.0 async with asyncpg, GeoAlchemy2 and Alembic

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** FastAPI is async; hiring needs explicit transactions and row-level locking; PostGIS columns must be first-class.  
**Decision:** SQLAlchemy 2.0 typed ORM in async mode over asyncpg, GeoAlchemy2 for `geography` columns, Alembic for migrations. Hand-written SQL (`text()`) is allowed for the candidate query and reservation update where clarity or performance needs it.  
**Consequences:** One well-documented stack; async session discipline (no lazy loading across awaits: use `selectinload` or explicit queries).  
**Alternatives:** SQLModel (thinner docs for advanced locking); raw asyncpg (more boilerplate); Django ORM (different framework).
