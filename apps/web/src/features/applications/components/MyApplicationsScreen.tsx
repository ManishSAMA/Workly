"use client";
/**
 * The worker's applications (/worker/applications): waiting ones first in view, finished ones a
 * tab away. An open application can be taken back.
 * Endpoints: GET /applications, POST /applications/{id}/withdraw
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const WAITING = ["SUBMITTED", "SHORTLISTED"];

export function MyApplicationsScreen() {
  const t = useTranslations("applications");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"waiting" | "closed">("waiting");
  const list = useQuery({ queryKey: ["my-applications"], queryFn: api.myApplications });
  const withdraw = useMutation({
    mutationFn: api.withdrawApplication,
    onSuccess: () => {
      toast(t("withdrawn"));
      for (const k of ["my-applications", "job-feed", "job"]) void qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(L.error(e), "error"),
  });
  const findJobs = <Link href="/worker/jobs" className={buttonStyles("primary")}>{t("findJobs")}</Link>;
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <QueryState query={list}>
        {({ items }) => {
          if (items.length === 0) return <EmptyState icon="briefcase" title={t("empty")} body={t("emptyBody")} action={findJobs} />;
          const groups = { waiting: items.filter((a) => WAITING.includes(a.status)), closed: items.filter((a) => !WAITING.includes(a.status)) };
          return (
            <>
              <Tabs label={t("title")} value={tab} onChange={setTab} options={[
                { key: "waiting", label: t("waiting"), count: groups.waiting.length },
                { key: "closed", label: t("closed"), count: groups.closed.length },
              ]} />
              {groups[tab].length === 0 ? <EmptyState icon="briefcase" title={t(`${tab}Empty`)} action={findJobs} /> : (
                <StaggerList items={groups[tab]} getKey={(a) => a.id} className="grid gap-3 md:grid-cols-2" renderItem={(a) => (
                  <Card className="flex h-full flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-lg font-bold leading-snug">
                        <Link href={`/worker/jobs/${a.job_id}`} className="hover:underline">{a.title}</Link>
                      </h2>
                      <Badge tone={a.status === "SELECTED" ? "success" : "neutral"}>{L.status(a.status)}</Badge>
                    </div>
                    <p className="text-sm text-muted">{L.status(a.demand_type)} · {a.locality_name} · {L.ago(a.created_at)}</p>
                    <p className="font-bold num">{L.pay(a.pay_paise, a.pay_unit)}</p>
                    <div className="mt-auto flex flex-wrap gap-2">
                      {a.assignment_id ? <Link href={`/worker/assignments/${a.assignment_id}`} className={buttonStyles("primary")}>{t("openWork")}</Link> : null}
                      {WAITING.includes(a.status) ? (
                        <ConfirmButton variant="secondary" title={t("withdrawTitle")} body={t("withdrawBody")} confirmLabel={t("withdraw")} onConfirm={() => withdraw.mutateAsync(a.id)}>
                          {t("withdraw")}
                        </ConfirmButton>
                      ) : null}
                    </div>
                  </Card>
                )} />
              )}
            </>
          );
        }}
      </QueryState>
    </section>
  );
}
