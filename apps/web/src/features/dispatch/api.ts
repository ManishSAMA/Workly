/**
 * Backend calls for the dispatch feature (FS-D10). Backend module: hiring.
 * Endpoints: GET /jobs/{id}/dispatch (poll every 5 s while ACTIVE)
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
