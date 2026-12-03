/**
 * Backend calls for the privacy feature (FS-D10). Backend module: privacy.
 * Endpoints: /privacy/consents, /privacy/requests*, /me/deletion-requests*
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
