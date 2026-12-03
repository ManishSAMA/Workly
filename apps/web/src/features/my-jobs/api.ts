/**
 * Backend calls for the my-jobs feature (FS-D10). Backend module: jobs.
 * Endpoints: GET /jobs?mine=true, GET /jobs/{id}, close/cancel/repost
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
