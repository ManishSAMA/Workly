/**
 * Backend calls for the candidates feature (FS-D10). Backend module: hiring.
 * Endpoints: GET /jobs/{id}/applications, shortlist / reject / select
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
