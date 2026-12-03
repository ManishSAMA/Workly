/**
 * Backend calls for the reviews feature (FS-D10). Backend module: reviews.
 * Endpoints: POST /assignments/{id}/review, POST /reviews/{id}/response, GET /users/{id}/reviews
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
