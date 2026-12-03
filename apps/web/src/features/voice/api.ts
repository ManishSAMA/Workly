/**
 * Backend calls for the voice feature (FS-D10). Backend module: voice.
 * Endpoints: POST /worker/voice-extractions, GET /worker/voice-extractions/{id}, confirm, abandon
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
