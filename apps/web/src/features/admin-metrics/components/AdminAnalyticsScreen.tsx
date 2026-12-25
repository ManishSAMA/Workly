"use client";
/**
 * Analytics (/admin/analytics): daily numbers, how far jobs get from posted to finished, and which
 * trades are asked for. Everything is also in a table. Endpoint: GET /admin/metrics/trends?days=
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { adminApi } from "@/lib/api/marketplace";
import { DayBars } from "./DayBars";

const SERIES = ["sign_ups", "jobs", "hires", "completed"] as const;
const FUNNEL = ["published", "with_interest", "hired", "completed"] as const;
const RANGES = ["7", "30", "90"] as const;

export function AdminAnalyticsScreen() {
  const t = useTranslations("admin.analytics");
  const [days, setDays] = useState<(typeof RANGES)[number]>("30");
  const q = useQuery({ queryKey: ["admin-trends", days], queryFn: () => adminApi.trends(Number(days)), placeholderData: keepPreviousData });
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Tabs label={t("range")} value={days} onChange={setDays} options={RANGES.map((d) => ({ key: d, label: t("lastDays", { n: Number(d) }) }))} />
      <QueryState query={q}>
        {(d) => (
          <>
            <div className="grid gap-3 md:grid-cols-2">{SERIES.map((s) => <DayBars key={s} title={t(s)} days={d.days} field={s} />)}</div>
            <div className="grid gap-3 lg:grid-cols-2">
              <Card className="space-y-4">
                <div><h2 className="font-bold">{t("funnel")}</h2><p className="text-sm text-muted">{t("funnelHint")}</p></div>
                <ul className="space-y-3">
                  {FUNNEL.map((k) => {
                    const share = d.funnel.published ? d.funnel[k] / d.funnel.published : 0;
                    return (
                      <li key={k} className="space-y-1">
                        <p className="flex justify-between gap-3 text-sm num"><span>{t(`steps.${k}`)}</span><span><b>{d.funnel[k]}</b> <span className="text-muted">{Math.round(share * 100)}%</span></span></p>
                        <div className="h-3 rounded-r-[4px] bg-surface-2" aria-hidden="true"><div className="h-full rounded-r-[4px] bg-fg" style={{ width: `${share * 100}%` }} /></div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
              <Card className="space-y-3">
                <h2 className="font-bold">{t("trades")}</h2>
                {d.trades.length === 0 ? <p className="text-muted">{t("noJobs")}</p> : (
                  <table className="w-full text-sm num">
                    <thead><tr className="border-b border-border text-left text-muted"><th className="py-2 font-semibold">{t("trade")}</th><th className="py-2 text-right font-semibold">{t("jobs")}</th><th className="py-2 text-right font-semibold">{t("places")}</th></tr></thead>
                    <tbody>{d.trades.map((x) => <tr key={x.trade_code} className="border-b border-border last:border-0"><td className="py-2">{x.label_en}</td><td className="py-2 text-right">{x.jobs}</td><td className="py-2 text-right">{x.filled}/{x.openings}</td></tr>)}</tbody>
                  </table>
                )}
              </Card>
            </div>
            <details className="rounded-card border border-border bg-surface">
              <summary className="min-h-touch cursor-pointer px-5 py-3 font-bold">{t("asTable")}</summary>
              <div className="overflow-x-auto px-5 pb-4">
                <table className="w-full min-w-[30rem] text-sm num">
                  <thead><tr className="border-b border-border text-left text-muted"><th className="py-2 font-semibold">{t("day")}</th>{SERIES.map((s) => <th key={s} className="py-2 text-right font-semibold">{t(s)}</th>)}</tr></thead>
                  <tbody>{[...d.days].reverse().map((x) => <tr key={x.day} className="border-b border-border last:border-0"><td className="py-1.5">{x.day}</td>{SERIES.map((s) => <td key={s} className="py-1.5 text-right">{x[s]}</td>)}</tr>)}</tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </QueryState>
    </section>
  );
}
