"use client";
/**
 * Route guards for the signed-in app. The server re-checks every request; these only avoid
 * showing screens that would fail.
 *
 * - RequireSignIn: while the first refresh is in flight shows a skeleton; when signed out
 *   redirects to /sign-in?next=<current path>.
 * - RequireCapability: also needs the worker or hiring capability; without it offers to add
 *   it on the account page instead of showing a broken screen.
 */
import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useSession } from "./SessionProvider";

export function RequireSignIn({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed-out") router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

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

export function RequireCapability({ cap, children }: { cap: "worker" | "demand"; children: ReactNode }) {
  const { session } = useSession();
  const t = useTranslations("auth.guard");
  const needed = cap === "worker" ? "WORKER" : "DEMAND";
  if (session && !session.user.capabilities.includes(needed)) {
    return (
      <Card className="mx-auto max-w-md p-6 text-center">
        <h1 className="text-xl font-bold">{t(cap === "worker" ? "workerTitle" : "demandTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("body")}</p>
        <Link
          href="/settings/account"
          className="mt-5 inline-flex min-h-touch items-center rounded-control border border-fg bg-brand px-5 text-sm font-bold text-brand-fg shadow-hard"
        >
          {t("cta")}
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}
