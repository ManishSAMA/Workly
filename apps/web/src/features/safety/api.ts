/**
 * Backend calls for the safety feature (FS-D10). Backend module: safety.
 * Endpoints: /blocks*, /reports*
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
