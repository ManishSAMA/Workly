/**
 * Backend calls for the notifications feature (FS-D10). Backend module: notifications.
 * Endpoints: GET /notifications, GET /notifications/unread-count, /me/notification-preferences
 *
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing. Add one typed function per endpoint as the backend ships it.
 */
export {};
