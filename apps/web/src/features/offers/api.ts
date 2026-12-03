/**
 * Backend calls for the offers feature (FS-D10). Backend module: hiring.
 * Endpoints: GET /offers/{id}, POST /offers/{id}/accept|decline
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
