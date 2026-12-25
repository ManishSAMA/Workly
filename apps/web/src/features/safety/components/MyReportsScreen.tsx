"use client";
/** The caller's own reports (/reports), newest first, with their status. Endpoint: GET /reports */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";
import { REPORT_TONE } from "../schema";

export function MyReportsScreen() {
  const t = useTranslations("safety");
  const L = useLabels();
  const list = useQuery({ queryKey: ["reports"], queryFn: api.reports });
  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("reportsTitle")} description={t("reportsDescription")} />
      <QueryState query={list}>
        {({ items }) => items.length === 0 ? <EmptyState icon="flag" title={t("reportsEmpty")} body={t("reportsEmptyBody")} /> : (
          <StaggerList items={items} getKey={(r) => r.id} className="space-y-3" renderItem={(r) => (
            <Link href={`/reports/${r.id}`} className="block">
              <Card className="lift space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-bold">{t(`categories.${r.category}`)}</h2>
                  <Badge tone={REPORT_TONE[r.status]}>{t(`statuses.${r.status}`)}</Badge>
                </div>
                <p className="line-clamp-2 text-sm text-muted">{r.description}</p>
                <p className="text-xs text-muted">{t(`targets.${r.target_type}`)} · {L.ago(r.created_at)}</p>
              </Card>
            </Link>
          )} />
        )}
      </QueryState>
    </section>
  );
}
