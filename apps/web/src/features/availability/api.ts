/**
 * Backend calls for the availability feature (FS-D10). Backend module: workers.
 * Endpoints: PUT /worker/availability, /worker/unavailable-ranges
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
