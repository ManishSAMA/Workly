# Changelog

One section per tagged release, newest first: Added / Changed / Fixed / Removed.

## [Unreleased]

### Added
- Hiring from start to finish: offers and jobs that expire, start code or QR, completion confirmed by both
  sides, cancellation, reviews both ways, worker search and longer projects.
- Trust and privacy: block, report, verification requests, review moderation, data download, account deletion.
- Admin area: users, jobs, reports, verification, roles, match settings, audit log, numbers, system health.
- Every web screen in English and Hindi, with loading, empty and error states, page titles, install
  icons, sitemap and a content security policy.
- Browser tests of the whole journey, and automatic checks for them and for the Android apps.
- `android` workflow that builds both APKs, signed with your own key when the secrets are set.

### Changed
- An Android build with an `https` API address blocks plain http and hides the server setting.
- A worker can hold one instant job at a time, also when accepting an offer.
- The refresh limit is 120 an hour (was 30), because each open tab refreshes on its own.
- Packages updated; `npm audit` reports no known problems.

### Fixed
- Opening several tabs at once, or a short server failure, signed people out.
- A hired worker was told that somebody else got the job.
- Saving a profile without a map point removed the saved pin.
- Pages sometimes failed to start correctly, and a click was sometimes lost, in the web app.

### Removed
- Empty scaffold files, the fake dispatch page and unused photo permissions in the Android apps.

## Starter code
- FastAPI modular monolith, PostgreSQL/PostGIS schema, MongoDB migration runner, Next.js web app, Docker
  Compose stack.
