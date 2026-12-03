# Adding a frontend feature

Feature folders already exist for every backend module (Folder Structure §9.6). For each screen:

1. `api.ts`: one typed function per endpoint, using `apiFetch` from `@/lib/api/client`.
2. `query-keys.ts` + `hooks.ts`: TanStack Query hooks (`useXQuery`, `useXMutation`).
3. `schema.ts`: a Zod schema for each form.
4. `components/<Screen>.tsx`: replace the `PlaceholderScreen` with the real screen.
   Start every component with the comment block in Folder Structure §15.3.
5. Every visible string goes in `messages/en.json` **and** `messages/hi.json`.
6. Use `src/components/motion/*` for animation. Check the page at 360 px and 1440 px wide.
