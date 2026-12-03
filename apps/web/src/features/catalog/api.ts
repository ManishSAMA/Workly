/**
 * Backend calls for the catalog feature (FS-D10). Backend module: catalog.
 * Endpoints: GET /catalog/trades, /catalog/skills, /catalog/localities
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
