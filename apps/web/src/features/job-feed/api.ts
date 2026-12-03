/**
 * Backend calls for the job-feed feature (FS-D10). Backend module: jobs.
 * Endpoints: GET /jobs (worker feed), GET /jobs/{id}
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
