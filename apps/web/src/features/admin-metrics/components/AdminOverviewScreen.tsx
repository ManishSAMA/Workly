"use client";
/**
 * Admin overview (/admin): marketplace counters in one grid, and links to the reports
 * and verification queues when they have work. Endpoint: GET /admin/metrics/overview (refreshes every 30 s)
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { StaggerList } from "@/components/motion/StaggerList";
import { ErrorState } from "@/components/ui/ErrorState";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminApi } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

/** Counter keys in display order; rates are 0..1 from the API and shown as percent. */
const KEYS = [
  "users", "published_workers", "available_now", "open_jobs", "jobs_7d", "live_assignments",
  "completed_assignments", "acceptance_rate", "reviews", "average_review", "open_reports", "pending_verifications", "suspended_users",
] as const;

/** Counters that are work to do, and where to do it. */
const QUEUES = { open_reports: "/admin/reports", pending_verifications: "/admin/verification" } as const;

export function AdminOverviewScreen() {
  const t = useTranslations("admin.overview");
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: adminApi.overview, refetchInterval: 30000 });
  const m = q.data;
  const format = (k: (typeof KEYS)[number]) =>
    k === "acceptance_rate" ? (n: number) => `${Math.round(n * 100)}%` : k === "average_review" ? (n: number) => n.toFixed(2) : undefined;

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {!m && !q.isError ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{KEYS.map((k) => <Skeleton key={k} className="h-24" />)}</div>
      ) : null}
      {m ? (
        <StaggerList
          items={[...KEYS]}
          getKey={(k) => k}
          className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
          renderItem={(k) => (
            <Card className={`h-full p-4 ${k in QUEUES && m[k] > 0 ? "border-warning" : ""}`}>
              <p className="text-xs text-muted sm:text-sm">{t(k)}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                {m[k] == null || (k === "average_review" && !m.reviews) ? "—" : <AnimatedNumber value={Number(m[k])} format={format(k)} />}
              </p>
              {k in QUEUES && m[k] > 0 ? (
                <Link href={QUEUES[k as keyof typeof QUEUES]} className="mt-1 inline-block text-sm font-bold underline decoration-2 underline-offset-4">{t("review")}</Link>
              ) : null}
            </Card>
          )}
        />
      ) : null}
    </section>
  );
}
