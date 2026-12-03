/**
 * Backend calls for the onboarding feature (FS-D10). Backend module: workers.
 * Endpoints: PUT /worker/profile (draft saved at every step)
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
