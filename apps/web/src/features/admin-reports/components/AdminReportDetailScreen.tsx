"use client";
/**
 * One report (/admin/reports/[reportId]): what was reported, the history of the person it is about,
 * internal notes, and the decision. The reason of the decision is sent to the reporter.
 * Endpoints: GET /admin/reports/{id}, POST /admin/reports/{id}/assign|notes|resolve
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { QueryState } from "@/components/ui/QueryState";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { REPORT_TONE } from "@/features/safety";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

/** The outcomes that fit each kind of target; the API refuses the others. */
function outcomesFor(target: string): string[] {
  const extra = target === "JOB" ? ["JOB_SUSPENDED"] : target.startsWith("REVIEW") ? ["CONTENT_REMOVED"] : [];
  return ["NO_ACTION", "WARNING", ...extra, "ACCOUNT_SUSPENDED"];
}

export function AdminReportDetailScreen() {
  const { reportId } = useParams<{ reportId: string }>();
  const t = useTranslations("admin.reports");
  const ts = useTranslations("safety");
  const L = useLabels();
  const q = useQuery({ queryKey: ["admin-report", reportId], queryFn: () => adminApi.report(reportId) });
  return (
    <QueryState query={q}>
      {(r) => {
        const open = !r.resolved_at;
        return (
          <section className="space-y-6">
            <ScreenHeader title={ts(`categories.${r.category}`)} description={`${ts(`targets.${r.target_type}`)} · ${L.dateTime(r.created_at)}`}
              action={<Badge tone={REPORT_TONE[r.status]}>{ts(`statuses.${r.status}`)}</Badge>} />
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card className="space-y-3">
                <h2 className="font-bold">{t("wrote", { name: r.reporter_name ?? "—" })}</h2>
                <p className="whitespace-pre-line text-pretty">{r.description}</p>
              </Card>
              <Card className="space-y-3">
                <h2 className="font-bold">{t("about")}</h2>
                {r.target ? (
                  <div className="border-l-2 border-fg pl-3">
                    <p className="font-semibold">{r.target_type === "JOB" ? <Link href={`/admin/jobs/${r.target_id}`} className="underline">{r.target.title}</Link> : r.target.title} · {L.status(r.target.status)}</p>
                    {r.target.text ? <p className="text-sm">{r.target.text}</p> : null}
                  </div>
                ) : null}
                {r.subject_user_id ? <p><Link href={`/admin/users/${r.subject_user_id}`} className="font-bold underline">{r.subject_name ?? "—"}</Link> · {L.status(r.subject_status)}</p> : null}
                {r.other_reports.length ? (
                  <ul className="space-y-1 border-t border-dashed border-border pt-3 text-sm">
                    {r.other_reports.map((o: Row) => <li key={o.id}><Link href={`/admin/reports/${o.id}`} className="underline">{ts(`categories.${o.category}`)}</Link> · {ts(`statuses.${o.status}`)} · {L.ago(o.created_at)}</li>)}
                  </ul>
                ) : <p className="text-sm text-muted">{t("firstReport")}</p>}
              </Card>
              <Notes r={r} />
              {open ? <Decide r={r} /> : (
                <Card className="space-y-2 border-fg">
                  <h2 className="font-bold">{t(`outcomes.${r.outcome}`)}</h2>
                  <p>{r.outcome_reason}</p>
                  <p className="text-sm text-muted">{r.assignee_name} · {L.dateTime(r.resolved_at)}</p>
                </Card>
              )}
            </div>
          </section>
        );
      }}
    </QueryState>
  );
}

function useAct<A>(fn: (arg: A) => Promise<unknown>, done: string) {
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { toast(done); for (const k of ["admin-report", "admin-reports", "admin-overview"]) void qc.invalidateQueries({ queryKey: [k] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
}

function Notes({ r }: { r: Row }) {
  const t = useTranslations("admin.reports");
  const L = useLabels();
  const [body, setBody] = useState("");
  const add = useAct((text: string) => adminApi.addReportNote(r.id, text), t("noteAdded"));
  return (
    <Card className="space-y-4">
      <h2 className="font-bold">{t("notes")}</h2>
      {r.notes.length ? (
        <ul className="space-y-3">{r.notes.map((n: Row) => <li key={n.id}><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-muted">{n.author_name} · {L.dateTime(n.created_at)}</p></li>)}</ul>
      ) : null}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate(body.trim(), { onSuccess: () => setBody("") }); }}>
        <Textarea label={t("addNote")} hint={t("noteHint")} rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!body.trim() || add.isPending}>{t("saveNote")}</Button>
      </form>
    </Card>
  );
}

function Decide({ r }: { r: Row }) {
  const t = useTranslations("admin.reports");
  const [outcome, setOutcome] = useState("NO_ACTION");
  const [reason, setReason] = useState("");
  const assign = useAct(() => adminApi.assignReport(r.id), t("taken"));
  const resolve = useAct(() => adminApi.resolveReport(r.id, outcome, reason.trim()), t("resolved"));
  return (
    <Card className="space-y-4 border-fg shadow-hard">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{t("decide")}</h2>
        {r.assignee_name ? <span className="text-sm text-muted">{t("assigned", { name: r.assignee_name })}</span> : <Button variant="secondary" disabled={assign.isPending} onClick={() => assign.mutate(undefined)}>{t("take")}</Button>}
      </div>
      <Select label={t("outcome")} value={outcome} onChange={(e) => setOutcome(e.target.value)} options={outcomesFor(r.target_type).map((o) => ({ value: o, label: t(`outcomes.${o}`) }))} />
      <p className="text-sm text-muted">{t(`outcomeHints.${outcome}`)}</p>
      <Textarea label={t("reason")} hint={t("reasonHint")} rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      <ConfirmButton variant={outcome === "NO_ACTION" ? "primary" : "danger"} disabled={reason.trim().length < 5} title={t(`outcomes.${outcome}`)} body={t(`outcomeHints.${outcome}`)} confirmLabel={t("close")} onConfirm={() => resolve.mutateAsync(undefined)}>
        {t("close")}
      </ConfirmButton>
    </Card>
  );
}
