"use client";
/** One of the caller's reports (/reports/[reportId]) and what the team decided. Endpoint: GET /reports/{id} */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { REPORT_TONE } from "../schema";

export function ReportDetailScreen() {
  const { reportId } = useParams<{ reportId: string }>();
  const t = useTranslations("safety");
  const L = useLabels();
  const report = useQuery({ queryKey: ["reports", reportId], queryFn: () => api.report(reportId) });
  return (
    <QueryState query={report}>
      {(r) => (
        <section className="max-w-2xl space-y-6">
          <ScreenHeader
            title={t(`categories.${r.category}`)}
            description={`${t(`targets.${r.target_type}`)} · ${L.dateTime(r.created_at)}`}
            action={<Badge tone={REPORT_TONE[r.status]}>{t(`statuses.${r.status}`)}</Badge>}
          />
          <Card className="space-y-2">
            <h2 className="font-bold">{t("youWrote")}</h2>
            <p className="whitespace-pre-line text-pretty">{r.description}</p>
          </Card>
          <Card className={r.resolved_at ? "space-y-2 border-fg shadow-hard" : "space-y-2"}>
            <h2 className="font-bold">{r.resolved_at ? t("answer") : t("waitingTitle")}</h2>
            <p className="text-pretty">{r.resolved_at ? r.outcome_reason : t("waitingBody")}</p>
            {r.resolved_at ? <p className="text-sm text-muted">{L.dateTime(r.resolved_at)}</p> : null}
          </Card>
        </section>
      )}
    </QueryState>
  );
}
