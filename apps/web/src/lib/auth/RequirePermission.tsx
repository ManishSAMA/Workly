"use client";
/**
 * Admin guard: signed in, and GET /admin/me answers (the caller holds an active admin role).
 * The server is authoritative (SAD §12.3): each admin endpoint checks the exact role again,
 * so a screen the role does not cover shows the API's 403 as an error line.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminApi } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { RequireSignIn } from "./RequireCapability";

export function RequirePermission({ children }: { children: ReactNode }) {
  return (
    <RequireSignIn>
      <AdminCheck>{children}</AdminCheck>
    </RequireSignIn>
  );
}

function AdminCheck({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const me = useQuery({ queryKey: ["admin-me"], queryFn: adminApi.me, retry: false });
  if (me.isPending) return <Skeleton className="m-6 h-40" />;
  if (me.isError) {
    return (
      <Card className="mx-auto mt-16 max-w-md p-6 text-center">
        <h1 className="text-xl font-bold">{t("denied")}</h1>
        <p className="mt-2 text-sm text-muted">{t("deniedBody")}</p>
        <Link href="/" className="mt-5 inline-flex min-h-touch items-center rounded-control border border-fg bg-brand px-5 text-sm font-bold text-brand-fg shadow-hard">
          {t("backToApp")}
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}
