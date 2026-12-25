"use client";
/**
 * ApplicationsPanel: people who applied to a job, best match first, with Hire and "Not this time".
 * Used on the job page and on the full Applicants page.
 * Endpoints: GET /jobs/{id}/applications, POST /applications/{id}/select|reject
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const GROUPS = {
  open: ["SUBMITTED", "SHORTLISTED"],
  hired: ["SELECTED"],
  closed: ["REJECTED", "WITHDRAWN", "EXPIRED"],
} as const;
type Group = keyof typeof GROUPS;

export function ApplicationsPanel({ jobId, canHire }: { jobId: string; canHire: boolean }) {
  const t = useTranslations("candidates");
  const [tab, setTab] = useState<Group>("open");
  const list = useQuery({ queryKey: ["applications", jobId], queryFn: () => api.applications(jobId), refetchInterval: 30_000 });
  return (
    <QueryState query={list}>
      {({ items }) => {
        if (items.length === 0) return <EmptyState icon="user" title={t("empty")} body={t("emptyBody")} />;
        const of = (g: Group) => items.filter((a) => (GROUPS[g] as readonly string[]).includes(a.status));
        return (
          <div className="space-y-4">
            <Tabs label={t("title")} value={tab} onChange={setTab} options={(Object.keys(GROUPS) as Group[]).map((g) => ({ key: g, label: t(g), count: of(g).length }))} />
            {of(tab).length === 0 ? <p className="text-muted">{t(`${tab}Empty`)}</p> : (
              <StaggerList items={of(tab)} getKey={(a) => a.id} className="space-y-3" renderItem={(a) => <Applicant a={a} canHire={canHire && tab === "open"} />} />
            )}
          </div>
        );
      }}
    </QueryState>
  );
}

function Applicant({ a, canHire }: { a: Row; canHire: boolean }) {
  const t = useTranslations("candidates");
  const tj = useTranslations("jobDetail");
  const tc = useTranslations("common2");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const refresh = () => { for (const k of ["applications", "job", "dispatch", "candidates", "assignments"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const onError = (e: unknown) => toast(L.error(e), "error");
  const hire = useMutation({ mutationFn: () => api.selectApplication(a.id), onSuccess: () => { toast(tj("hiredNote")); refresh(); }, onError });
  const reject = useMutation({ mutationFn: () => api.rejectApplication(a.id), onSuccess: () => { toast(t("rejected")); refresh(); }, onError });
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold">{a.display_name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted num">
            <span className="inline-flex items-center gap-1 text-fg"><Icon name="star" className="h-4 w-4 fill-current text-accent" label={tc("rating")} /> {Number(a.rating).toFixed(1)}</span>
            {a.match_score != null ? <span>{tj("matchScore", { score: Number(a.match_score).toFixed(0) })}</span> : null}
            <span>{L.ago(a.created_at)}</span>
          </p>
        </div>
        {canHire ? null : <Badge tone={a.status === "SELECTED" ? "success" : "neutral"}>{L.status(a.status)}</Badge>}
      </div>
      {a.message ? <p className="border-l-2 border-border pl-3 text-pretty">{a.message}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {canHire ? (
          <>
            <Button onClick={() => hire.mutate()} disabled={hire.isPending || reject.isPending}>{tj("hire")}</Button>
            <ConfirmButton variant="ghost" title={t("rejectTitle", { name: a.display_name })} body={t("rejectBody")} confirmLabel={t("reject")} onConfirm={() => reject.mutateAsync()}>{t("reject")}</ConfirmButton>
          </>
        ) : null}
        <Link href={`/hire/workers/${a.worker_user_id}`} className="inline-flex min-h-touch items-center px-2 text-sm font-bold underline decoration-2 underline-offset-4">{tj("viewProfile")}</Link>
      </div>
    </Card>
  );
}
