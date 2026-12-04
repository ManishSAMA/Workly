# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Workers (primary):** tradespeople who work by the day or by the job (plumbers, electricians, carpenters and similar). They use low-end Android phones, often on slow mobile data, and many read Hindi first. Their job: find nearby work, answer instant offers fast, and get paid fairly.
- **Hirers:** households, contractors and small businesses who need a skilled worker nearby, often within the hour.
- **Admins:** a small team that runs trust and safety: users, verification, jobs, audit and roles.
- First city: Gurugram (NCR). _Inferred from the seed data and the brief; the user did not object._

## Product Purpose

Workly connects nearby skilled workers with people who need work done. A hirer posts a job; Workly ranks the best workers near it and, for urgent jobs, sends the offer to the top 5 at once; the first worker to accept gets the job. Success means a hirer has a confirmed worker within minutes, and a worker gets steady, fairly paid work close to home.

## Positioning

Worker-first, local and instant: ranked matching by skill, distance, availability, experience, rating and wage, with a transparent score; instant dispatch to five workers where the first acceptance wins; privacy by default (only the locality is shown until a hire, then address and phone are shared).

## Operating Context

- Workers check offers on the move, outdoors, one-handed, on small screens; instant offers expire in 10 minutes.
- Hirers post from a phone or a laptop and watch the dispatch live.
- Sign-in is by phone number and a one-time code. A Terms and Privacy consent is required before use.
- Verification is a demo in the MVP: an admin approves identity, address and skill checks by hand.

## Capabilities and Constraints

- Web app: Next.js (App Router), TypeScript, Tailwind, Motion (LazyMotion), Lenis; FastAPI backend; Supabase Postgres and Storage.
- English and Hindi everywhere; Hindi text runs 20–30% longer.
- No voice in the MVP. No payments in the app (pay is agreed and shown, not processed).
- Not built yet: admin reviews, reports, analytics; worker portfolio, availability schedule, work history; privacy settings.

## Brand Commitments

- Name: Workly. Product promise: "A calm, trustworthy marketplace for finding nearby skilled work and hiring in minutes."
- Visual direction is Workshop Craft (user chose Option A, 2026-12-03): warm paper and ink, tight corners, hard shadows, mono spec tags, marigold only for instant/urgent, green only for available/verified, a neighbourhood map as the signature, real worker photos (never drawn faces). It replaced the earlier blue/yellow Material 3 Expressive direction. System/Light/Dark stays.

## Evidence on Hand

- Demo data only (seeded workers, a demo hirer and a demo admin). No real customers, testimonials, ratings or usage numbers exist; do not invent them.
- Academic project report: `docs/report/Workly_Project-II_Report.pdf`.

## Product Principles

1. Worker first: when worker and hirer needs conflict, choose the simpler, faster, lower-data worker experience.
2. Speed with trust: instant where it matters (offers, dispatch), careful where it matters (consent, verification, admin reasons and audit).
3. Privacy by default: show the locality and distance, never an exact address, until a hire.
4. Honest numbers: scores, ratings and pay are real and explained; never decorative.

## Accessibility & Inclusion

WCAG 2.2 AA; 48 px touch targets; body text 16 px or larger; full Hindi support without clipping; respect reduced motion; usable on low-end Android over slow data.
