/**
 * The signed-in session, kept in memory only (SAD §12.5, ADR-023).
 *
 * - The access token never touches localStorage: a page reload loses it on purpose, and
 *   SessionProvider gets a new one from POST /auth/refresh (the HttpOnly refresh cookie).
 * - `status` lets guards tell "not known yet" (first refresh in flight) from "signed out",
 *   so a reload does not flash the sign-in page.
 */
export type Capability = "WORKER" | "DEMAND";

/** The `user` object of SignInOut (API §10.2). */
export type SessionUser = {
  id: string;
  display_name: string | null;
  locale: "en" | "hi";
  status: "ACTIVE" | "DEACTIVATED" | "PENDING_DELETION";
  capabilities: Capability[];
  is_admin: boolean;
  is_new: boolean;
  pending_consents: string[];
};

/** Response of POST /auth/otp/verify and POST /auth/refresh. */
export type SignInOut = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  user: SessionUser;
};

export type Session = {
  accessToken: string;
  expiresAt: number; // epoch ms
  user: SessionUser;
};

/** "unreachable": the first refresh got no answer, so nobody knows yet; the page offers to try again. */
export type SessionStatus = "unknown" | "signed-in" | "signed-out" | "unreachable";

type State = { status: SessionStatus; session: Session | null };

let state: State = { status: "unknown", session: null };
const listeners = new Set<() => void>();

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export const sessionStore = {
  get: (): Session | null => state.session,
  /** Snapshot for useSyncExternalStore (same object until something changes). */
  getState: (): State => state,
  /** Store a session built from a sign-in or refresh response. */
  signIn(body: SignInOut) {
    emit({
      status: "signed-in",
      session: { accessToken: body.access_token, expiresAt: Date.now() + body.expires_in * 1000, user: body.user },
    });
  },
  /** Replace the access token and/or user without changing anything else. */
  update(patch: Partial<Session>) {
    if (state.session) emit({ status: "signed-in", session: { ...state.session, ...patch } });
  },
  signOut() {
    emit({ status: "signed-out", session: null });
  },
  /** `false` while a new attempt runs, `true` when it failed. A session that is known stays as it is. */
  setUnreachable(failed: boolean) {
    if (state.status === "unknown" || state.status === "unreachable") emit({ status: failed ? "unreachable" : "unknown", session: null });
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** Server render snapshot: always "unknown", so server and first client render match. */
export const SERVER_STATE: State = { status: "unknown", session: null };
