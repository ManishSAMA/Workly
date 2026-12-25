"use client";
/**
 * WorkerProfileView: what a hirer sees of a worker: trades, skills, badges, photos of past work,
 * work history, when they usually work and reviews. No phone number and no exact place.
 * Shared by the public profile and by the worker's own preview.
 * Endpoints: GET /workers/{user_id}, GET /users/{user_id}/reviews
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { DAYS } from "@/features/availability";
import { ReviewCard } from "@/features/reviews";
import { ApiError } from "@/lib/api/errors";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

export function WorkerProfileView({ userId, actions }: { userId: string; actions?: (p: Row) => ReactNode }) {
  const t = useTranslations("publicWorker");
  const ta = useTranslations("availability");
  const tc = useTranslations("common2");
  const td = useTranslations("workerDashboard");
  const tv = useTranslations("verification");
  const L = useLabels();
  const worker = useQuery({ queryKey: ["worker", userId], queryFn: () => api.worker(userId) });
  const reviews = useQuery({ queryKey: ["reviews", userId], queryFn: () => api.reviewsOf(userId) });
  if (worker.error instanceof ApiError && worker.error.status === 404) return <EmptyState icon="user" title={t("unavailable")} body={t("unavailableBody")} />;
  return (
    <QueryState query={worker}>
      {(p) => {
        const received = (reviews.data?.items ?? []).filter((r) => r.direction === "DEMAND_REVIEWS_WORKER");
        return (
          <section className="space-y-6">
            <ScreenHeader
              title={p.display_name}
              description={t("summary", { locality: L.place(p.locality), rating: Number(p.reputation.smoothed_score).toFixed(1), count: p.reputation.review_count })}
              action={p.available_now ? <Badge tone="success">{td("availableNow")}</Badge> : null}
            />
            <Card className="space-y-4">
              <div className="flex items-start gap-4">
                <WorkerAvatar name={p.display_name} url={p.photo_url} className="shrink-0" />
                <div className="space-y-2">
                  {p.bio ? <p className="max-w-prose text-pretty">{p.bio}</p> : null}
                  <p className="text-sm text-muted">{td("jobsCount", { n: p.reputation.completed_assignments })}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.badges.map((b: Row) => <Badge key={b.kind} tone="success"><Icon name="shield" className="h-3 w-3" /> {tv(b.kind)} · {b.is_mock ? tc("verifiedDemo") : L.status("VERIFIED")}</Badge>)}
                  </div>
                </div>
              </div>
              <ul className="space-y-1.5 border-t border-dashed border-border pt-4">
                {p.trades.map((tr: Row) => (
                  <li key={tr.trade_code} className="flex flex-wrap justify-between gap-2">
                    <span><b>{L.label(tr)}</b> · {t("years", { count: tr.experience_years })}</span>
                    {tr.expected_daily_paise ? <span className="font-bold num">{L.pay(tr.expected_daily_paise, "DAY")}</span> : null}
                  </li>
                ))}
              </ul>
              {p.status_note ? <p className="border-l-2 border-fg pl-3">{p.status_note}</p> : null}
              {Object.keys(p.weekly_schedule ?? {}).length ? (
                <div>
                  <h2 className="mb-2 text-sm font-semibold">{t("hours")}</h2>
                  <ul className="flex flex-wrap gap-2 text-sm num">
                    {DAYS.filter((d) => p.weekly_schedule[d]?.length).map((d) => (
                      <li key={d} className="rounded-control border border-border px-2.5 py-1"><b>{ta(`short.${d}`)}</b> {p.weekly_schedule[d].map((h: string[]) => h.join("–")).join(", ")}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {p.skills.length ? <div className="flex flex-wrap gap-2">{p.skills.map((s: Row) => <Badge key={s.code} tone="brand">{L.label(s)}</Badge>)}</div> : null}
            </Card>
            {actions?.(p)}
            {p.portfolio.length ? (
              <section className="space-y-3">
                <h2 className="display text-2xl">{t("pastWork")}</h2>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {p.portfolio.map((i: Row) => (
                    <li key={i.id}>
                      <a href={i.url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL that expires */}
                        <img src={i.url} alt={i.caption ?? t("pastWorkPhoto")} loading="lazy" className="aspect-square w-full rounded-card border border-border object-cover" />
                      </a>
                      {i.caption ? <p className="mt-1 text-sm text-muted">{i.caption}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {p.work_history?.length ? (
              <section className="space-y-3">
                <h2 className="display text-2xl">{t("history")}</h2>
                <Card>
                  <ul className="divide-y divide-border">
                    {p.work_history.map((h: Row) => (
                      <li key={h.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="font-bold">{h.title}</p>
                        <p className="text-sm text-muted">{[L.label(h), h.employer_label, yearsOf(h, t("today"))].filter(Boolean).join(" · ")}</p>
                        {h.description ? <p className="mt-1 text-sm">{h.description}</p> : null}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-dashed border-border pt-3 text-xs text-muted">{t("selfDeclared")}</p>
                </Card>
              </section>
            ) : null}
            <section className="space-y-3">
              <h2 className="display text-2xl">{t("reviews")}</h2>
              <QueryState query={reviews}>
                {() => received.length === 0 ? <p className="text-muted">{t("noReviews")}</p> : (
                  <ul className="space-y-3">{received.map((r) => <li key={r.id}><ReviewCard r={r} name={r.reviewer_name ?? ""} /></li>)}</ul>
                )}
              </QueryState>
            </section>
          </section>
        );
      }}
    </QueryState>
  );
}

/** "2019 – 2022", "2019 – today", or nothing when no year was given. */
export function yearsOf(h: Row, today: string): string {
  if (!h.start_year && !h.end_year) return "";
  return `${h.start_year ?? "…"} – ${h.end_year ?? today}`;
}
