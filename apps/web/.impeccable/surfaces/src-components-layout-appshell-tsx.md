---
version: 1
slug: "src-components-layout-appshell-tsx"
primary_target: "src/components/layout/AppShell.tsx"
related_targets: []
---

Scope: the signed-in app (worker, hirer, settings, admin) and sign-in. Mode: Operate.
Task: workers answer offers and manage work one-handed on low-end Android; hirers post and watch dispatch; admins review.

## Direction contract
THESIS: The Neighborhood Workbench. Each screen has one sure-handed primary region (a tonal, large-radius container holding the main action) and quiet lists below; refuses the uniform grid of same-weight white cards.
OWN-WORLD: slate page; blue (rgb 29 78 216) for action and orientation with blue tonal containers; yellow (rgb 250 204 21, dark-blue text) only for pay, ratings and urgency; M3 Expressive shape scale: 12 px controls, 20 px cards, 28 px hero containers, pill buttons that morph to 14 px while pressed; emphasized 800-weight headlines; navigation bar with a 64x32 pill indicator behind the icon; System, Light, Dark.
STORY: a worker sees at a glance whether they are available and what offer is open, and accepts in one tap; a hirer sees who is coming.
FIRST VIEWPORT: worker home: greeting + availability state in a blue tonal hero container with the yellow "Go available" action; open offers directly below with a yellow Accept.
FORM: pinned by the user's DESIGN.md plus "Material 3 Expressive". seed: none (pinned) "use impecabble ... feel professonal but easy to use like metrial 3 expressive" + DESIGN.md. Signature interaction: spring shape-morph on press; motion grammar: spring for spatial moves, 150/220/350 ms fades, 40 ms stagger capped at 8.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
