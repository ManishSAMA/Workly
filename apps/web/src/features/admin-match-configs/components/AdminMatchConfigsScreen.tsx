"use client";
/** How workers are ranked right now (/admin/match-configs), in plain words. Read-only. Endpoint: GET /admin/match-config */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { adminApi } from "@/lib/api/marketplace";

export function AdminMatchConfigsScreen() {
  const t = useTranslations("admin.match");
  const tp = useTranslations("jobDetail.parts");
  const q = useQuery({ queryKey: ["admin-match"], queryFn: adminApi.matchConfig });
  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <QueryState query={q}>
        {(c) => (
          <>
            <Card className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">{t("weights")}</h2><span className="font-mono text-xs text-muted">{c.version}</span></div>
              <ul className="space-y-3">
                {Object.entries(c.weights as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, w]) => (
                  <li key={k} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                    <span>{tp(k)}</span>
                    <span className="h-3 rounded-r-[4px] bg-surface-2" aria-hidden="true"><span className="block h-full rounded-r-[4px] bg-fg" style={{ width: `${w * 100}%` }} /></span>
                    <b className="text-right num">{Math.round(w * 100)}%</b>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-3 font-bold">{t("rules")}</h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>{t("dispatch", { n: c.instant_dispatch.batch_size, min: c.instant_dispatch.response_window_minutes })}</li>
                <li>{t("widen", { factor: c.instant_dispatch.radius_widen_factor, n: c.instant_dispatch.max_widenings })}</li>
                <li>{t("prior", { rating: c.reputation.prior, n: c.reputation.confidence_m })}</li>
                <li>{t("experience", { years: c.experience.cap_years })}</li>
              </ul>
            </Card>
            <p className="text-sm text-muted">{t("readOnly")}</p>
          </>
        )}
      </QueryState>
    </section>
  );
}
