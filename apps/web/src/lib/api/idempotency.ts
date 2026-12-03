/**
 * One Idempotency-Key per user action (API §3.7). Reuse the same key when the user retries
 * the same action, so the server replays the result instead of acting twice.
 */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
