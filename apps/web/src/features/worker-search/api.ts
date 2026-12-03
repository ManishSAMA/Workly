/**
 * Backend calls for the worker-search feature (FS-D10). Backend module: matching.
 * Endpoints: GET /workers/search, GET /workers/{user_id}
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
