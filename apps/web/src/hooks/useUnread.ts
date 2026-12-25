"use client";
/** How many notifications are unread, for the dot on the inbox tab. Asks every 30 s while visible. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/marketplace";
import { useSession } from "@/lib/auth/SessionProvider";

export function useUnread(): number {
  const { status } = useSession();
  const q = useQuery({ queryKey: ["unread"], queryFn: api.unreadCount, refetchInterval: 30_000, enabled: status === "signed-in" });
  return q.data?.count ?? 0;
}
