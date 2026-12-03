# ADR-017: UUIDv7 identifiers and integer paise for money

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** Public IDs must be non-sequential (IDOR resistance, spec §13.1). Money must be exact.  
**Decision:** UUIDv7 generated in the app; amounts as `BIGINT` paise with `INR`; API uses `amount_paise`.  
**Consequences:** Time-ordered IDs index well; clients must convert paise ↔ rupees for display and input.  
**Alternatives:** UUIDv4 (random index inserts); `NUMERIC(12,2)` rupees (also exact, but mixing decimal handling across Python/JS is error-prone).
