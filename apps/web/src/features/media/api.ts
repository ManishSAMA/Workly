/**
 * Backend calls for the media feature (FS-D10). Backend module: media.
 * Endpoints: POST /media/uploads, POST /media/{id}/finalize, GET /media/{id}
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
