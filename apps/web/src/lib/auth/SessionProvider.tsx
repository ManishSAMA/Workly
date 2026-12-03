"use client";
/**
 * Bootstraps the session once per page load (API §4.3 step 1): POST /auth/refresh turns the
 * HttpOnly refresh cookie into an access token in memory. Guards read the result through
 * useSession().
 */
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { CSRF_COOKIE, readCookie } from "./csrf";
import { refreshSession } from "./refresh";
import { SERVER_STATE, sessionStore } from "./session-store";

export function SessionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (sessionStore.getState().status !== "unknown") return;
    // No CSRF cookie means the browser has never signed in here (or signed out): skip the
    // round trip, which would only answer 403 CSRF_FAILED.
    if (!readCookie(CSRF_COOKIE)) sessionStore.signOut();
    else void refreshSession();
  }, []);
  return <>{children}</>;
}

/** Current session state; re-renders when it changes. */
export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.getState, () => SERVER_STATE);
}
