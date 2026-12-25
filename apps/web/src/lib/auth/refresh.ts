/**
 * Single-flight token refresh: concurrent callers share one in-flight request (SAD §12.11),
 * so a burst of expired requests never causes a refresh storm (and never trips the
 * server's reuse detection, API §4.4).
 *
 * Outcome handling (API §4.3):
 * - 200: store the new token and user.
 * - 401 SESSION_EXPIRED / SESSION_REVOKED, 403 CSRF_FAILED / ACCOUNT_SUSPENDED: signed out.
 * - Network error, 429 or 5xx: a known session stays. On the first load it is "unreachable":
 *   the user sees "Try again" and is not sent to the sign-in page for a short network failure.
 */
import { env } from "@/lib/env";
import { csrfHeaders } from "./csrf";
import { sessionStore, type Session, type SignInOut } from "./session-store";

/**
 * One refresh at a time across all tabs of this browser. The cookie changes with every refresh,
 * so when several tabs open at once, a slow one would send a cookie that is two versions old and
 * the server would sign everybody out. Very old browsers have no Web Locks; they go without.
 */
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  return typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("workly-refresh", run) as Promise<T> : run();
}

let inFlight: Promise<Session | null> | null = null;

export function refreshSession(): Promise<Session | null> {
  inFlight ??= inTurn(async () => {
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
      else sessionStore.setUnreachable(true);
      return null;
    } catch {
      sessionStore.setUnreachable(true);
      return null;
    } finally {
      inFlight = null;
    }
  });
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
