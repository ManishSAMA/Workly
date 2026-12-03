"use client";
/**
 * TanStack Query hooks for the account feature.
 *
 * Mutations also update the in-memory session (lib/auth/session-store.ts), so the top bar,
 * guards and role switcher see a new name or capability without a refresh.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/SessionProvider";
import { sessionStore } from "@/lib/auth/session-store";
import { addCapability, getMe, listSessions, revokeSession, updateMe, type MeOut } from "./api";
import { accountKeys } from "./query-keys";

function syncSession(me: MeOut, accessToken?: string, expiresIn?: number) {
  const s = sessionStore.get();
  if (!s) return;
  sessionStore.update({
    ...(accessToken ? { accessToken, expiresAt: Date.now() + (expiresIn ?? 900) * 1000 } : {}),
    user: { ...s.user, display_name: me.display_name, locale: me.locale, capabilities: me.capabilities },
  });
}

export function useMe() {
  const { session } = useSession();
  const userId = session?.user.id ?? "";
  return useQuery({ queryKey: accountKeys.me(userId), queryFn: getMe, enabled: Boolean(session) });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateMe,
    onSuccess: (me) => {
      qc.setQueryData(accountKeys.me(me.id), me);
      syncSession(me);
    },
  });
}

export function useAddCapability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: addCapability,
    onSuccess: (out) => {
      qc.setQueryData(accountKeys.me(out.me.id), out.me);
      syncSession(out.me, out.access_token, out.expires_in);
    },
  });
}

export function useSessions() {
  const { session } = useSession();
  return useQuery({
    queryKey: accountKeys.sessions(session?.user.id ?? ""),
    queryFn: listSessions,
    enabled: Boolean(session),
  });
}

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: revokeSession,
    onSuccess: () => qc.invalidateQueries({ queryKey: accountKeys.all }),
  });
}
