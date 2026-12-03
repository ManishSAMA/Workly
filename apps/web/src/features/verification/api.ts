/**
 * Backend calls for the verification feature (FS-D10). Backend module: verification.
 * Endpoints: GET /me/verifications, POST /verification/{kind}/start
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
