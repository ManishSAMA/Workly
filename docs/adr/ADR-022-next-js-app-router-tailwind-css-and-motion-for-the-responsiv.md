# ADR-022: Next.js App Router, Tailwind CSS and Motion for the responsive, animated UI

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed  
**Context:** The brief requires a responsive frontend with animation; the report fixes Next.js, TypeScript and Tailwind.  
**Decision:** App Router with Client Components for authenticated areas; Tailwind mobile-first; Motion for animation with tokens and reduced-motion support (12.10); TanStack Query for server state.  
**Consequences:** Consistent motion language with little custom code; Motion adds bundle weight, so it is loaded only in client areas.  
**Alternatives:** CSS-only animation (harder for layout/exit animations); GSAP (heavier, imperative); a component kit like MUI (heavier, harder to make feel local and light).
