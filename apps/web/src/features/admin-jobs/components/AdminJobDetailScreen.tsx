"use client";
/** One job for support and moderation (/admin/jobs/[jobId]): state, places, hires, offers and reports. Endpoint: GET /admin/jobs/{id} */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function AdminJobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const t = useTranslations("admin.jobs");
  const ts = useTranslations("safety");
  const L = useLabels();
  const q = useQuery({ queryKey: ["admin-job", jobId], queryFn: () => adminApi.job(jobId) });
  return (
    <QueryState query={q}>
      {(j) => (
        <section className="space-y-6">
          <ScreenHeader title={j.title} action={<Badge>{L.status(j.status)}</Badge>}
            description={<>{L.status(j.demand_type)} · {j.locality_name} · <Link href={`/admin/users/${j.owner_id}`} className="font-bold underline">{j.owner_name ?? "—"}</Link></>} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card className="space-y-3">
              {j.description ? <p className="whitespace-pre-line text-pretty">{j.description}</p> : null}
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {(["created_at", "published_at", "start_at", "expires_at"] as const).filter((k) => j[k]).map((k) => <div key={k}><dt className="text-muted">{t(k)}</dt><dd>{L.dateTime(j[k])}</dd></div>)}
                {j.cancel_reason ? <div className="col-span-2"><dt className="text-muted">{t("cancel_reason")}</dt><dd>{L.status(j.cancel_reason)}</dd></div> : null}
              </dl>
            </Card>
            <Card className="space-y-3">
              <h2 className="font-bold">{t("places")}</h2>
              <ul className="space-y-2">{j.positions.map((p: Row) => <li key={p.id} className="flex flex-wrap justify-between gap-2 num"><span>{L.status(p.trade_code)} · {p.filled_count}/{p.openings}</span><b>{L.pay(p.pay_paise, p.pay_unit)}</b></li>)}</ul>
              {j.offers.length ? <p className="flex flex-wrap gap-1.5 border-t border-dashed border-border pt-3">{j.offers.map((o: Row) => <Badge key={o.status}>{L.status(o.status)} {o.n}</Badge>)}</p> : null}
            </Card>
            <Card className="space-y-3">
              <h2 className="font-bold">{t("hires")}</h2>
              {j.assignments.length === 0 ? <p className="text-muted">{t("noHires")}</p> : (
                <ul className="space-y-2">{j.assignments.map((a: Row) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2"><Link href={`/admin/users/${a.worker_user_id}`} className="font-bold underline">{a.worker_name}</Link><span className="text-sm text-muted">{L.dateTime(a.created_at)}</span><Badge>{L.status(a.status)}</Badge></li>)}</ul>
              )}
            </Card>
            <Card className="space-y-3">
              <h2 className="font-bold">{t("reports")}</h2>
              {j.reports.length === 0 ? <p className="text-muted">{t("noReports")}</p> : (
                <ul className="space-y-2">{j.reports.map((r: Row) => <li key={r.id}><Link href={`/admin/reports/${r.id}`} className="font-bold underline">{ts(`categories.${r.category}`)}</Link> · {ts(`statuses.${r.status}`)}</li>)}</ul>
              )}
            </Card>
          </div>
        </section>
      )}
    </QueryState>
  );
}
