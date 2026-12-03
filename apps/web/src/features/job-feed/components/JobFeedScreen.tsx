"use client";
/**
 * Job feed (/worker/jobs): open project and employment jobs in the worker's trades, nearest
 * first, with one-tap Apply. Instant jobs do not appear here: they arrive as offers.
 * Endpoints: GET /jobs?view=feed, POST /positions/{id}/applications
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";
import { api } from "@/lib/api/marketplace";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";

export function JobFeedScreen() {
  const qc = useQueryClient();
  const t = useTranslations("jobFeed");
  const L = useLabels();
  const [note, setNote] = useState("");
  const feed = useQuery({ queryKey: ["job-feed"], queryFn: api.jobFeed });
  const apply = useMutation({
    mutationFn: api.apply,
    onSuccess: () => {
      setNote(t("applied"));
      qc.invalidateQueries({ queryKey: ["job-feed"] });
    },
    onError: (e) => setNote(L.error(e)),
  });
  const items = feed.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}
      {feed.isSuccess && items.length === 0 ? (
        <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
      ) : (
        <StaggerList
          items={items}
          getKey={(j) => j.position_id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Card className="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{j.title}</h3>
                <Badge tone="brand">{j.demand_type === "PROJECT" ? L.status("PROJECT") : t("job")}</Badge>
              </div>
              <p className="text-sm text-muted">
                {j.locality_name} · {formatDistanceKm(Number(j.distance_km))} · {t("openings", { count: j.openings - j.filled_count })}
              </p>
              <p className="text-lg font-bold">
                {formatPaise(j.pay_paise)} <span className="text-sm font-normal text-muted">/ {L.unit(j.pay_unit)}</span>
              </p>
              <div className="mt-auto">
                {j.my_application_status ? (
                  <Badge tone="success">{t("appliedBadge", { status: L.status(j.my_application_status) })}</Badge>
                ) : (
                  <Button onClick={() => apply.mutate(j.position_id)} disabled={apply.isPending}>
                    {t("apply")}
                  </Button>
                )}
              </div>
            </Card>
          )}
        />
      )}
    </section>
  );
}
