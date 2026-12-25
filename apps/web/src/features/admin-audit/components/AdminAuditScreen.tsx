"use client";
/**
 * Audit log (/admin/audit): the newest 200 admin actions, who did them and why. Read only.
 * A table on wide screens, stacked cards on phones. Endpoint: GET /admin/audit (TECH_ADMIN)
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { ErrorState } from "@/components/ui/ErrorState";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminApi } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

export function AdminAuditScreen() {
  const t = useTranslations("admin.audit");
  const L = useLabels();
  const q = useQuery({ queryKey: ["admin-audit"], queryFn: adminApi.audit });
  const items = q.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isPending ? <Skeleton className="h-64" /> : null}
      {q.isSuccess && items.length === 0 ? <EmptyState icon="shield" title={t("empty")} /> : null}
      {items.length ? (
        <FadeIn>
          <Card className="overflow-hidden p-0">
            <table className="w-full text-left text-sm">
              <thead className="hidden border-b border-border bg-bg text-xs uppercase tracking-wide text-muted md:table-header-group">
                <tr>
                  {(["when", "actor", "action", "target", "reason"] as const).map((k) => (
                    <th key={k} scope="col" className="px-4 py-3 font-semibold">{t(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((a) => (
                  <tr key={a.id} className="grid gap-0.5 px-4 py-3 md:table-row md:p-0">
                    <td className="text-xs text-muted md:px-4 md:py-3 md:text-sm md:whitespace-nowrap">{L.dateTime(a.created_at)}</td>
                    <td className="font-medium md:px-4 md:py-3">{a.actor_name ?? "—"}</td>
                    <td className="font-mono text-xs md:px-4 md:py-3">{a.action}</td>
                    <td className="text-xs text-muted md:px-4 md:py-3">{a.target_type}</td>
                    <td className="md:px-4 md:py-3">{a.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </FadeIn>
      ) : null}
    </section>
  );
}
