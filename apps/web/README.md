# Workly web (`apps/web`)

Next.js (App Router) + Tailwind CSS + Motion, English and Hindi (next-intl). Mobile first.

## Run

```bash
npm install
cp ../../.env.example .env.local     # or set API_PROXY_TARGET=http://localhost:8000
npm run dev                          # http://localhost:3000 → redirects to /en
```

Locally, `/api/*` is forwarded to FastAPI at `http://localhost:8000` by default
(`API_PROXY_TARGET` overrides it), so the browser sees one origin just as it does behind Caddy in Docker.

| Command | What |
|---|---|
| `npm run build` | Production build (standalone server) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Vitest unit tests |
| `npm run e2e` | Playwright (app must be running; `npx playwright install chromium` once) |
| `npm run gen:api` | Regenerate `src/lib/api/schema.d.ts` from `docs/api/openapi.json` |

## Sign-in and the session

| Piece | File |
|---|---|
| Phone → code request | `features/auth/components/SignInScreen.tsx` |
| Six-box code input, demo-code banner, resend timer | `features/auth/components/OtpInput.tsx`, `VerifyOtpScreen.tsx` |
| Where to go after sign-in (`?next=` is same-site only) | `features/auth/redirect.ts` |
| Access token in memory, user, status | `lib/auth/session-store.ts` |
| Restore the session on page load (`POST /auth/refresh`) | `lib/auth/SessionProvider.tsx` |
| Single-flight refresh, sign-out, CSRF header | `lib/auth/refresh.ts`, `lib/auth/csrf.ts` |
| Route guards (`/sign-in?next=…`, "add the worker role") | `lib/auth/RequireCapability.tsx` |
| Account page: name, language, roles, sign out | `features/account/components/AccountSettingsScreen.tsx` |

The access token is never stored in `localStorage`. A reload gets a new one from the HttpOnly refresh cookie.
Cookies are `Secure` unless the API runs with `COOKIE_SECURE=false`; browsers accept Secure cookies on
`http://localhost`, so only set it to false when testing on another plain-HTTP host.

`API_PROXY_TARGET` is read when Next builds its rewrites: `npm run dev` picks it up at start, but for
`npm run build && npm start` it must be set during the build.

## Where things go

| I am adding… | Put it in |
|---|---|
| A page | `src/app/[locale]/…/page.tsx`, rendering a screen from `src/features/<f>` |
| A screen, form, or its API calls | `src/features/<f>/components/`, `api.ts`, `hooks.ts`, `schema.ts` |
| A reusable button/input | `src/components/ui/` |
| An animation | `src/components/motion/` — numbers only in `tokens.ts` |
| Text the user sees | `messages/en.json` **and** `messages/hi.json` |

## Responsive layout (SAD §12.9)

| Width | Navigation |
|---|---|
| < 768 px | Bottom tab bar (`BottomNav`) |
| ≥ 768 px | Icon rail (`SideNav`) |
| ≥ 1024 px | Sidebar with labels |
| ≥ 1280 px | Content max 1200 px, centred |

## Animation rules (SAD §12.10)

- Use the components in `src/components/motion/`; never hard-code durations.
- Animate only `transform` and `opacity`.
- `MotionConfig reducedMotion="user"` (in `providers/MotionProvider.tsx`) and a CSS override in
  `globals.css` switch animation off for users who ask their OS for reduced motion.
- Don't animate on every poll refresh; animate only new or changed items.

## Status

Built: landing page, sign-in form, worker dashboard (sample data), instant-dispatch radar preview,
responsive shells, all 54 routes from Folder Structure §9.2. Every other route shows a placeholder
that names the backend endpoints it will use. Sign-in is not connected until the backend
`identity` module exists.
