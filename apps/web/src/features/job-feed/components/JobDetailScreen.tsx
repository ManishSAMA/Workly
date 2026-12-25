"use client";
/**
 * One open job for a worker (/worker/jobs/[jobId]): everything needed to decide, then Apply with an
 * optional message. After applying it shows the status and can take the application back.
 * Endpoints: GET /jobs/{id}, POST /positions/{id}/applications, POST /applications/{id}/withdraw
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import { JobFacts } from "@/components/domain/JobFacts";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { QueryState } from "@/components/ui/QueryState";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { SafetyActions } from "@/features/safety";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { useRouter } from "@/i18n/navigation";

export function JobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const t = useTranslations("jobView");
  const L = useLabels();
  const router = useRouter();
  const job = useQuery({ queryKey: ["job", jobId], queryFn: () => api.job(jobId) });
  return (
    <QueryState query={job}>
      {(j) => {
        const open = ["OPEN", "PARTIALLY_FILLED"].includes(j.status);
        return (
          <section className="space-y-6">
            <ScreenHeader title={j.title} description={L.status(j.demand_type)} action={open ? null : <Badge>{L.status(j.status)}</Badge>} />
            {j.positions.map((p: Row) => <Position key={p.id} p={p} open={open} mine={j.my_applications?.find((a: Row) => a.position_id === p.id)} />)}
            <JobFacts job={j} hirer={{ name: j.hirer?.first_name, rating: j.hirer?.rating ?? null, reviewCount: j.hirer?.review_count ?? 0, jobsDone: j.hirer?.jobs_done, kind: j.hirer?.account_kind }} />
            <SafetyActions
              target={{ type: "JOB", id: j.id }}
              person={j.hirer ? { id: j.hirer.user_id, name: j.hirer.first_name ?? t("thisHirer") } : undefined}
              onBlocked={() => router.push("/worker/jobs")}
            />
          </section>
        );
      }}
    </QueryState>
  );
}

/** One role on the job: its pay, its free places and the Apply form. */
function Position({ p, open, mine }: { p: Row; open: boolean; mine?: Row }) {
  const t = useTranslations("jobView");
  const tf = useTranslations("jobFeed");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [message, setMessage] = useState("");
  const refresh = () => { for (const k of ["job", "job-feed", "my-applications"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const onError = (e: unknown) => toast(L.error(e), "error");
  const apply = useMutation({ mutationFn: () => api.apply(p.id, message.trim()), onSuccess: () => { toast(t("applied")); refresh(); }, onError });
  const withdraw = useMutation({ mutationFn: () => api.withdrawApplication(mine!.id), onSuccess: () => { toast(t("withdrawn")); refresh(); }, onError });
  const waiting = mine && ["SUBMITTED", "SHORTLISTED"].includes(mine.status);
  const left = p.openings - p.filled_count;
  const canApply = open && left > 0 && (!mine || mine.status === "WITHDRAWN");
  return (
    <Card className="space-y-4 border-fg shadow-hard">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{p.trade_label ?? L.status(p.trade_code)} · {tf("openings", { count: left })}</p>
          <p className="text-3xl font-extrabold num">{L.pay(p.pay_paise, p.pay_unit)}</p>
        </div>
        {mine ? <Badge tone={mine.status === "SELECTED" ? "success" : "neutral"}>{L.status(mine.status)}</Badge> : null}
      </div>
      {canApply ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); apply.mutate(); }}>
          <Textarea label={t("message")} hint={t("messageHint")} rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Button type="submit" disabled={apply.isPending} className="w-full sm:w-auto">{apply.isPending ? t("applying") : tf("apply")}</Button>
        </form>
      ) : null}
      {waiting ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{t("waiting")}</p>
          <ConfirmButton variant="secondary" title={t("withdrawTitle")} body={t("withdrawBody")} confirmLabel={t("withdraw")} onConfirm={() => withdraw.mutateAsync()}>{t("withdraw")}</ConfirmButton>
        </div>
      ) : null}
      {!open || left <= 0 ? <p className="text-sm text-muted">{t("closed")}</p> : null}
    </Card>
  );
}
