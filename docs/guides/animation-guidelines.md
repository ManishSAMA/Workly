# Animation guidelines (summary of SAD §12.10)

Animation should explain a change (something appeared, moved, or was confirmed). It must never
make the user wait, and it switches off for users who ask their OS for reduced motion.

## Use the building blocks

| Component (`src/components/motion/`) | Use it for |
|---|---|
| `FadeIn` | Content appearing as it scrolls into view |
| `StaggerList` | Search results, job feeds (items enter one after another; re-sorting slides) |
| `PageTransition` | Already applied to every marketplace page via `(marketplace)/template.tsx` |
| `AnimatedNumber` | Match scores, counters |
| `CheckmarkDraw` | Confirmed hire, review submitted |
| `RadarRings` | Instant dispatch in progress |
| `Pulse` | Recording / available-now dot |

```tsx
<StaggerList items={jobs} getKey={(j) => j.id} renderItem={(j) => <JobCard job={j} />} />
```

## Rules

- Numbers live only in `tokens.ts` (`duration.fast` 150 ms, `base` 220 ms, `slow` 350 ms).
- Animate `transform` and `opacity` only (plus `width` for score bars).
- Never animate on every poll; animate only new or changed items (stable keys = IDs).
- Errors never shake or flash.
- Motion (`motion/react`) only in client components; static public pages prefer CSS.
- Test with reduced motion on: Chrome DevTools → Rendering → *Emulate prefers-reduced-motion*.
