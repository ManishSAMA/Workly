"use client";
/**
 * Admin overview (/admin): marketplace counters in one grid, and a link to the verification
 * queue when it has requests. Endpoint: GET /admin/metrics/overview (refreshes every 30 s)
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { StaggerList } from "@/components/motion/StaggerList";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminApi } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

/** Counter keys in display order; rates are 0..1 from the API and shown as percent. */
const KEYS = [
  "users", "published_workers", "available_now", "open_jobs", "jobs_7d", "live_assignments",
  "completed_assignments", "acceptance_rate", "reviews", "average_review", "pending_verifications", "suspended_users",
] as const;

export function AdminOverviewScreen() {
  const t = useTranslations("admin.overview");
  const L = useLabels();
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: adminApi.overview, refetchInterval: 30000 });
  const m = q.data;
  const format = (k: (typeof KEYS)[number]) =>
    k === "acceptance_rate" ? (n: number) => `${Math.round(n * 100)}%` : k === "average_review" ? (n: number) => n.toFixed(2) : undefined;

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      {q.isError ? <p role="alert" className="text-danger">{L.error(q.error)}</p> : null}
      {!m && !q.isError ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{KEYS.map((k) => <Skeleton key={k} className="h-24" />)}</div>
      ) : null}
      {m ? (
        <StaggerList
          items={[...KEYS]}
          getKey={(k) => k}
          className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
          renderItem={(k) => (
            <Card className={`h-full p-4 ${k === "pending_verifications" && m[k] > 0 ? "border-warning/60" : ""}`}>
              <p className="text-xs text-muted sm:text-sm">{t(k)}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                <AnimatedNumber value={Number(m[k] ?? 0)} format={format(k)} />
              </p>
              {k === "pending_verifications" && m[k] > 0 ? (
                <Link href="/admin/verification" className="mt-1 inline-block text-sm font-bold underline decoration-2 underline-offset-4">{t("review")}</Link>
              ) : null}
            </Card>
          )}
        />
      ) : null}
    </section>
  );
}
