"use client";
/** Reports queue (/admin/reports): most urgent and oldest first, or the closed ones. Endpoint: GET /admin/reports?status= */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { REPORT_TONE } from "@/features/safety";
import { adminApi } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function AdminReportsScreen() {
  const t = useTranslations("admin.reports");
  const ts = useTranslations("safety");
  const L = useLabels();
  const [tab, setTab] = useState<"OPEN" | "CLOSED">("OPEN");
  const list = useQuery({ queryKey: ["admin-reports", tab], queryFn: () => adminApi.reports(tab), refetchInterval: 60_000 });
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Tabs label={t("title")} value={tab} onChange={setTab} options={[{ key: "OPEN", label: t("open") }, { key: "CLOSED", label: t("closed") }]} />
      <QueryState query={list}>
        {({ items }) => items.length === 0 ? <EmptyState icon="flag" title={t("empty")} /> : (
          <StaggerList items={items} getKey={(r) => r.id} className="grid gap-3 lg:grid-cols-2" renderItem={(r) => (
            <Link href={`/admin/reports/${r.id}`} className="block h-full">
              <Card className="lift flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-bold">{ts(`categories.${r.category}`)}</h2>
                  <span className="flex gap-1.5">
                    {r.priority === 2 && tab === "OPEN" ? <Badge tone="danger">{t("urgent")}</Badge> : null}
                    <Badge tone={REPORT_TONE[r.status]}>{ts(`statuses.${r.status}`)}</Badge>
                  </span>
                </div>
                <p className="line-clamp-2 text-sm">{r.description}</p>
                <p className="mt-auto text-sm text-muted">{t("line", { subject: r.subject_name ?? "—", reporter: r.reporter_name ?? "—" })} · {L.ago(r.created_at)}</p>
                {r.subject_report_count > 1 ? <p className="text-sm font-bold text-warning">{t("repeat", { count: r.subject_report_count })}</p> : null}
              </Card>
            </Link>
          )} />
        )}
      </QueryState>
    </section>
  );
}
