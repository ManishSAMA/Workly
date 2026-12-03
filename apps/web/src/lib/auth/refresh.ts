/**
 * Single-flight token refresh: concurrent callers share one in-flight request (SAD §12.11),
 * so a burst of expired requests never causes a refresh storm (and never trips the
 * server's reuse detection, API §4.4).
 *
 * Outcome handling (API §4.3):
 * - 200: store the new token and user.
 * - 401 SESSION_EXPIRED / SESSION_REVOKED, 403 CSRF_FAILED / ACCOUNT_SUSPENDED: signed out.
 * - Network error or 5xx: keep the current state; the caller may retry later.
 */
import { env } from "@/lib/env";
import { csrfHeaders } from "./csrf";
import { sessionStore, type Session, type SignInOut } from "./session-store";

let inFlight: Promise<Session | null> | null = null;

export function refreshSession(): Promise<Session | null> {
  inFlight ??= (async () => {
    try {
      const res = await fetch(`${env.NEXT_PUBLIC_API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json", ...csrfHeaders() },
      });
      if (res.ok) {
        sessionStore.signIn((await res.json()) as SignInOut);
        return sessionStore.get();
      }
      if (res.status === 401 || res.status === 403) sessionStore.signOut();
      else if (sessionStore.getState().status === "unknown") sessionStore.signOut();
      return null;
    } catch {
      if (sessionStore.getState().status === "unknown") sessionStore.signOut();
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** POST /auth/sign-out (API §4.5). The local session is cleared even if the call fails. */
export async function signOut(): Promise<void> {
  try {
    await fetch(`${env.NEXT_PUBLIC_API_BASE}/auth/sign-out`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    });
  } finally {
    sessionStore.signOut();
  }
}
