/**
 * Backend calls for the worker-profile feature (FS-D10). Backend module: workers.
 * Endpoints: GET/PUT /worker/profile, POST /worker/profile/publish
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
