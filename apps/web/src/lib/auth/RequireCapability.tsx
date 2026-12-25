"use client";
/**
 * Route guards for the signed-in app. The server re-checks every request; these only avoid
 * showing screens that would fail.
 *
 * - RequireSignIn: while the first refresh is in flight shows a skeleton; when the
 *   server cannot be reached offers to try again; when signed out
 *   redirects to /sign-in?next=<current path>.
 * - RequireCapability: also needs the worker or hiring capability; without it shows the
 *   fallback (AddRole), which offers to add it.
 */
import { useEffect, type ReactNode } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePathname, useRouter } from "@/i18n/navigation";
import { refreshSession } from "./refresh";
import { sessionStore } from "./session-store";
import { useSession } from "./SessionProvider";

export function RequireSignIn({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed-out") router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status === "unreachable") {
    return <ErrorState error={new TypeError("offline")} onRetry={() => { sessionStore.setUnreachable(false); void refreshSession(); }} />;
  }
  if (status !== "signed-in") {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  return <>{children}</>;
}

/** `fallback` is shown instead of the page while the account lacks the role. */
export function RequireCapability({ cap, fallback, children }: { cap: "worker" | "demand"; fallback: ReactNode; children: ReactNode }) {
  const { session } = useSession();
  const needed = cap === "worker" ? "WORKER" : "DEMAND";
  return <>{session && !session.user.capabilities.includes(needed) ? fallback : children}</>;
}
