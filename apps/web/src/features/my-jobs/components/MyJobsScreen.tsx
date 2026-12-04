"use client";
/**
 * The hirer's jobs (/hire/jobs, also the hire dashboard), newest first, with status.
 * Endpoint: GET /jobs?view=mine
 */
import { useQuery } from "@tanstack/react-query";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";

const TONE: Record<string, "success" | "warning" | "brand" | "neutral" | "danger"> = {
  OPEN: "brand", PARTIALLY_FILLED: "warning", FILLED: "success", COMPLETED: "success", CANCELLED: "danger", DRAFT: "neutral",
};

export function MyJobsScreen({ hire = false }: { hire?: boolean }) {
  const t = useTranslations("myJobs");
  const tn = useTranslations("nav");
  const L = useLabels();
  const jobs = useQuery({ queryKey: ["my-jobs"], queryFn: api.myJobs });
  const items = jobs.data?.items ?? [];
  const post = <Link href="/hire/jobs/new"><Button>{tn("postJob")}</Button></Link>;
  return (
    <section className="space-y-6">
      <ScreenHeader title={hire ? t("hireTitle") : t("title")} description={t("description")} action={post} />
      {jobs.isSuccess && items.length === 0 ? (
        <EmptyState title={t("emptyTitle")} body={t("emptyBody")} action={post} />
      ) : (
        <StaggerList
          items={items}
          getKey={(j) => j.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Link href={`/hire/jobs/${j.id}`}>
              <Card className="flex h-full flex-col gap-2 transition-colors duration-200 hover:border-brand/40 hover:bg-surface-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{j.title}</h3>
                  <Badge tone={TONE[j.status] ?? "neutral"}>{L.status(j.status)}</Badge>
                </div>
                <p className="text-sm text-muted">{L.status(j.demand_type)} · {j.locality_name}</p>
                {j.positions?.[0] ? (
                  <p className="text-sm">
                    {j.positions[0].trade_label} · {t("hiredCount", { filled: j.positions[0].filled_count, openings: j.positions[0].openings })} ·{" "}
                    {L.pay(j.positions[0].pay_paise, j.positions[0].pay_unit)}
                  </p>
                ) : null}
              </Card>
            </Link>
          )}
        />
      )}
    </section>
  );
}
