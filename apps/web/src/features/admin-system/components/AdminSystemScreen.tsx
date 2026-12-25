"use client";
/**
 * System (/admin/system): is the background worker running, when did each periodic task last
 * finish, and which jobs gave up. Endpoints: GET /admin/system, POST /admin/system/jobs/{id}/retry
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { useToast } from "@/components/ui/Toast";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";

const QUEUE = ["PENDING", "RUNNING", "RETRY", "SUCCEEDED", "DEAD"];

export function AdminSystemScreen() {
  const t = useTranslations("admin.system");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-system"], queryFn: adminApi.system, refetchInterval: 15_000 });
  const retry = useMutation({
    mutationFn: adminApi.retryJob,
    onSuccess: () => { toast(t("queued")); void qc.invalidateQueries({ queryKey: ["admin-system"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  const every = (s: number) => (s < 3600 ? t("everyMin", { n: Math.round(s / 60) }) : t("everyHour", { n: Math.round(s / 3600) }));
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <QueryState query={q}>
        {(d) => (
          <>
            <Card className={cn("flex items-start gap-3", d.worker_ok ? "border-success" : "border-danger")}>
              <Icon name={d.worker_ok ? "check" : "alert"} className={cn("mt-0.5 h-6 w-6 shrink-0", d.worker_ok ? "text-success" : "text-danger")} />
              <div><p className="font-bold">{d.worker_ok ? t("ok") : t("down")}</p><p className="text-sm text-muted">{d.worker_ok ? t("okHint") : t("downHint")}</p></div>
              <p className="ml-auto font-mono text-xs text-muted">{d.environment} · {d.version}</p>
            </Card>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {QUEUE.map((s) => <Card key={s} className="p-4"><dt className="text-sm text-muted">{t(`queue.${s}`)}</dt><dd className="text-2xl font-extrabold num">{d.queue[s] ?? 0}</dd></Card>)}
            </dl>
            <section className="space-y-3">
              <h2 className="display text-2xl">{t("tasks")}</h2>
              <ul className="divide-y divide-border rounded-card border border-border bg-surface">
                {d.schedule.map((x: Row) => (
                  <li key={x.job_type} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span><b>{t.has(`names.${x.job_type.replace(".", "_")}`) ? t(`names.${x.job_type.replace(".", "_")}`) : x.job_type}</b><span className="block text-sm text-muted">{every(x.every_seconds)}</span></span>
                    <span className="text-sm">{x.last_success ? t("last", { when: L.ago(x.last_success) }) : t("never")}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className="display text-2xl">{t("dead")}</h2>
              {d.dead_jobs.length === 0 ? <p className="text-muted">{t("noDead")}</p> : (
                <ul className="divide-y divide-border rounded-card border border-border bg-surface">
                  {d.dead_jobs.map((x: Row) => (
                    <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0"><b className="block truncate font-mono text-sm">{x.job_type}</b><span className="text-sm text-muted">{L.dateTime(x.finished_at)} · {t("tries", { n: x.attempts })}</span></span>
                      <Badge tone="danger">{x.last_error_code ?? "?"}</Badge>
                      <Button variant="secondary" disabled={retry.isPending} onClick={() => retry.mutate(x.id)}>{t("retry")}</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </QueryState>
    </section>
  );
}
