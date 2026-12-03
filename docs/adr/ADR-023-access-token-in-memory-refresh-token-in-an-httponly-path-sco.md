# ADR-023: Access token in memory, refresh token in an HttpOnly path-scoped cookie

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** v0.1 §12.5 forbids long-lived bearer tokens in local storage; same-origin routing (ADR-012) allows cookies.  
**Decision:** 15-minute access JWT kept in memory and sent as a bearer header; refresh secret in `workly_rt` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/v1/auth`) with double-submit CSRF on refresh/sign-out; rotation with reuse detection.  
**Consequences:** XSS cannot read the refresh token; a page reload costs one refresh call.  
**Alternatives:** Cookie-only sessions for every request (needs CSRF on all mutations); tokens in `localStorage` (rejected).
