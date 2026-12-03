/**
 * Backend calls for the job-post feature (FS-D10). Backend module: jobs.
 * Endpoints: POST /jobs, PATCH /jobs/{id}, POST /jobs/{id}/publish
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
