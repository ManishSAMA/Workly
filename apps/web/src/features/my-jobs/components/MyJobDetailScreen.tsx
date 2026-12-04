"use client";
/**
 * One of the hirer's jobs (/hire/jobs/[jobId]).
 *  - INSTANT: a live dispatch map while the offers are out (polls every 3 s): each offered
 *    worker is a tag at their distance from the job, with their live answer. The first worker to accept appears under "Hired".
 *    If nobody accepts, the hirer picks from the ranked list below.
 *  - Ranked list: every eligible worker, reasons first as a plain checklist; the six score
 *    parts wait behind "Score details". "Offer job" sends that worker the position.
 *  - Applications (project / employment jobs): best match first, "Hire" selects one.
 *  - Cancel asks once inline before it calls the API (it cannot be undone).
 * Endpoints: GET /jobs/{id}, GET /jobs/{id}/dispatch, GET /positions/{id}/candidates,
 *            POST /positions/{id}/offers, GET /jobs/{id}/applications, POST /applications/{id}/select,
 *            POST /jobs/{id}/cancel
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { SectorMap } from "@/components/domain/SectorMap";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { cn } from "@/lib/utils";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDistanceKm } from "@/lib/format/distance";
import { api, type Row } from "@/lib/api/marketplace";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";
import { useNow } from "@/hooks/useNow";
import { HOT_MS, mmss } from "@/lib/format/countdown";
import { Link } from "@/i18n/navigation";

/** The six weighted score components (SAD §15.8), in weight order. */
const PARTS = ["skill", "distance", "availability", "experience", "reputation", "wage"] as const;
/** Maximum points of each part, so each bar shows how full that part is. */
// Matches the API default weights (apps/api/app/modules/matching/default_config.json) × 100.
const PART_MAX: Record<(typeof PARTS)[number], number> = { skill: 30, distance: 25, availability: 15, experience: 15, reputation: 10, wage: 5 };

/** Badge colour of each offer answer; the text comes from messages "status". */
const OFFER_TONE: Record<string, "accent" | "success" | "neutral"> = { SENT: "accent", ACCEPTED: "success" };

/** Score details: one labelled bar per part, all in ink (colour never encodes a category here). */
function ScoreDetail({ points }: { points: Record<string, number> }) {
  const t = useTranslations("jobDetail");
  return (
    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2 sm:gap-x-6">
      {PARTS.map((k) => {
        const v = Number(points[k] ?? 0);
        return (
          <li key={k} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span className="text-muted">{t(`parts.${k}`)}</span>
            <span className="h-2 overflow-hidden rounded-[3px] border border-fg/40">
              <span className="block h-full bg-fg" style={{ width: `${Math.min(100, (v / PART_MAX[k]) * 100)}%` }} />
            </span>
            <span className="text-right font-mono text-xs num">{v.toFixed(1)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Where a dispatched worker's tag sits on the map: around the job, farther for longer distances. */
function tagPosition(i: number, n: number, km: number | undefined) {
  const angle = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
  const r = 18 + Math.min(km ?? 2, 4) * 7; // % of the map box
  const x = Math.min(78, Math.max(22, 50 + Math.cos(angle) * r * 1.3)); // keep the whole tag inside the map
  return { left: `${x}%`, top: `${50 + Math.sin(angle) * r}%` };
}

export function MyJobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const qc = useQueryClient();
  const t = useTranslations("jobDetail");
  const tc = useTranslations("common2");
  const tv = useTranslations("verification");
  const L = useLabels();
  const now = useNow(1000);
  const [note, setNote] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const job = useQuery({ queryKey: ["job", jobId], queryFn: () => api.job(jobId) });
  const instant = job.data?.demand_type === "INSTANT";
  const dispatch = useQuery({
    queryKey: ["dispatch", jobId],
    queryFn: () => api.dispatch(jobId),
    enabled: Boolean(job.data),
    refetchInterval: (q) => (q.state.data?.dispatch_status === "ACTIVE" ? 3000 : false),
  });
  const position: Row | undefined = job.data?.positions?.[0];
  const open = ["OPEN", "PARTIALLY_FILLED"].includes(job.data?.status);
  const candidates = useQuery({
    queryKey: ["candidates", position?.id],
    queryFn: () => api.candidates(position!.id),
    enabled: Boolean(position && open),
  });
  const applications = useQuery({
    queryKey: ["applications", jobId],
    queryFn: () => api.applications(jobId),
    enabled: Boolean(job.data && !instant),
  });
  const refresh = () => ["job", "dispatch", "candidates", "applications"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const offer = useMutation({
    mutationFn: (workerId: string) => api.sendOffer(position!.id, workerId),
    onSuccess: () => { setNote(t("offerSent")); refresh(); },
    onError: (e) => setNote(L.error(e)),
  });
  const select = useMutation({
    mutationFn: api.selectApplication,
    onSuccess: () => { setNote(t("hiredNote")); refresh(); },
    onError: (e) => setNote(L.error(e)),
  });
  const cancel = useMutation({
    mutationFn: () => api.cancelJob(jobId),
    onSuccess: () => { setConfirmCancel(false); setNote(t("cancelled")); refresh(); },
    onError: (e) => setNote(L.error(e)),
  });

  const j = job.data;
  if (job.isError) return <p role="alert" className="text-danger">{L.error(job.error)}</p>;
  if (!j) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  const d = dispatch.data;
  const offers: Row[] = d?.offers ?? [];
  const offered = new Map<string, string>(offers.map((o) => [o.worker_user_id, o.status]));
  const waiting = offers.filter((o) => o.status === "SENT").length;
  const kmByWorker = new Map<string, number>((candidates.data?.items ?? []).map((c: Row) => [c.user_id, Number(c.distance_km)]));
  const kind = L.status(j.demand_type);
  // Time left on the open offers: the same clock the worker sees on their card.
  const lastExpiry = Math.max(0, ...offers.filter((o) => o.status === "SENT" && o.expires_at).map((o) => Date.parse(o.expires_at)));
  const leftMs = lastExpiry ? lastExpiry - now : 0;
  const hot = waiting > 0 && leftMs > 0 && leftMs < HOT_MS;

  return (
    <section className="space-y-6">
      <ScreenHeader
        title={j.title}
        description={
          <p className="flex flex-wrap gap-1.5 pt-1 text-fg">
            <span className={cn("spec", j.demand_type === "INSTANT" && "bg-accent text-accent-fg")}>
              {j.demand_type === "INSTANT" ? <Icon name="bolt" className="h-3 w-3" /> : null} {kind}
            </span>
            {position ? <span className="spec num">{L.pay(position.pay_paise, position.pay_unit)}</span> : null}
            <span className="spec">{j.locality_name}</span>
          </p>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {open ? null : <Badge tone={j.status === "FILLED" ? "success" : j.status === "CANCELLED" ? "danger" : "brand"}>{L.status(j.status)}</Badge>}
            {open && !confirmCancel ? <Button variant="secondary" onClick={() => setConfirmCancel(true)}>{t("cancelJob")}</Button> : null}
            {open && confirmCancel ? (
              <span className="flex items-center gap-2 text-sm">
                {t("cancelAsk")}
                <Button variant="danger" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{tc("yesCancel")}</Button>
                <Button variant="ghost" onClick={() => setConfirmCancel(false)}>{tc("no")}</Button>
              </span>
            ) : null}
          </div>
        }
      />
      {note ? <p role="status" className="text-sm font-medium">{note}</p> : null}

      {instant && d?.dispatch_status === "ACTIVE" ? (
        <div className="grid overflow-hidden rounded-card border border-fg bg-surface shadow-hard md:grid-cols-[1fr_20rem]">
          {/* Live map: the job in the centre, each asked worker as a tag at their distance. Illustrative streets. */}
          <div className="relative h-56 overflow-hidden border-b border-fg bg-bg md:h-64 md:border-b-0 md:border-r" aria-hidden="true">
            <SectorMap className="absolute inset-0 text-fg" />
            <span className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-fg" />
            <span className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-accent bg-fg" />
            <span className="spec absolute left-1/2 top-1/2 mt-4 -translate-x-1/2 bg-fg text-bg">{t("you")}</span>
            {offers.map((o, i) => {
              const km = kmByWorker.get(o.worker_user_id);
              return (
                <span
                  key={o.id ?? o.worker_user_id}
                  className={cn(
                    "spec absolute -translate-x-1/2 -translate-y-1/2 num",
                    o.status === "SENT" && "bg-accent text-accent-fg",
                    o.status === "ACCEPTED" && "border-success bg-success text-surface",
                    !["SENT", "ACCEPTED"].includes(o.status) && "bg-surface text-muted line-through",
                  )}
                  style={tagPosition(i, offers.length, km)}
                >
                  {(o.display_name ?? t("worker")).split(" ")[0]}
                  {km != null ? ` · ${formatDistanceKm(km)}` : ""}
                </span>
              );
            })}
          </div>
          <div className="flex flex-col gap-3 p-5">
            <p className="font-mono text-xs font-bold uppercase text-muted">{t("liveDispatch")}</p>
            <h2 className="text-2xl font-extrabold leading-tight">{t("finding", { count: offers.length })}</h2>
            <p className="text-sm text-muted text-pretty">{t("findingBody")}</p>
            <div className="mt-auto flex gap-1.5" aria-hidden="true">
              {offers.map((o) => (
                <span
                  key={o.id ?? o.worker_user_id}
                  className={cn("h-2.5 flex-1 rounded-[3px] border border-fg", o.status === "SENT" ? (hot ? "bg-warning" : "bg-accent") : o.status === "ACCEPTED" ? "bg-success" : "bg-surface")}
                />
              ))}
            </div>
            <p role="status" className="font-mono text-xs font-bold uppercase num">
              {t("counts", { waiting, declined: offers.filter((o) => o.status === "DECLINED" || o.status === "EXPIRED").length })}
              {waiting > 0 && leftMs > 0 ? <span className={cn(hot && "text-warning")}> · {t("left", { time: mmss(leftMs) })}</span> : null}
            </p>
            <ul className="sr-only">
              {offers.map((o) => (
                <li key={o.id ?? o.worker_user_id}>{o.display_name ?? t("worker")}: {L.status(o.status)}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {instant && d?.dispatch_status === "FALLBACK" ? (
        <Card className="flex items-start gap-3 border-warning/60 bg-warning/5">
          <Icon name="search" className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <p className="text-sm">{t("fallback")}</p>
        </Card>
      ) : null}

      {d?.hired?.length ? (
        <FadeIn>
          <Card className="border-success shadow-hard">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Icon name="check" className="h-5 w-5 text-success" /> {t("hired")}
            </h2>
            <ul className="divide-y divide-border">
              {d.hired.map((h: Row) => (
                <li key={h.assignment_id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium">{h.display_name}</span>
                  <Link href={`/hire/assignments/${h.assignment_id}`} className="inline-flex min-h-touch items-center text-sm font-bold underline decoration-2 underline-offset-4">
                    {t("contactLink")}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </FadeIn>
      ) : null}

      {open && candidates.data ? (
        <section className="space-y-3" aria-labelledby="matches-heading">
          <h2 id="matches-heading" className="display text-2xl">{t("bestMatches")}</h2>
          {candidates.data.items.length === 0 ? (
            <Card className="text-sm text-muted">{t("noMatches")}</Card>
          ) : (
            <StaggerList
              items={candidates.data.items}
              getKey={(c) => c.user_id}
              className="space-y-3"
              renderItem={(c) => {
                const best = c.rank === 1;
                const first = (c.display_name ?? "").split(" ")[0];
                return (
                  <Card className={cn("grid grid-cols-[3rem_1fr] gap-x-3 gap-y-3 sm:grid-cols-[4.5rem_1fr_auto] sm:gap-x-4", best && "border-fg shadow-hard")}>
                    <WorkerAvatar name={c.display_name} url={c.photo_url} className="h-12 w-12 text-base sm:h-[4.5rem] sm:w-[4.5rem] sm:text-xl" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="text-xl font-extrabold">{c.display_name}</span>
                        {best ? <span className="spec bg-fg text-bg">{t("bestMatch")}</span> : null}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted num">
                        <span>{c.locality_name}</span>
                        <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-fg">
                          <Icon name="star" className="h-3.5 w-3.5 fill-current text-accent" label={tc("rating")} />
                          {Number(c.rating).toFixed(1)} ({c.review_count})
                        </span>
                        {c.verified?.map((k: string) => (
                          <span key={k} className="spec border-success text-success">
                            <Icon name="shield" className="h-3 w-3" /> {tv(k)} · {tc("verifiedDemo")}
                          </span>
                        ))}
                      </p>
                      {/* The best match shows its reasons; the others fold them behind "Why <name>". */}
                      <details className="group/why mt-2" open={best}>
                        <summary className={cn("inline-flex min-h-touch cursor-pointer list-none items-center gap-1 text-sm font-bold", best && "sr-only")}>
                          <Icon name="chevronDown" className="h-4 w-4 transition-transform group-open/why:rotate-180" />
                          {t("why", { name: first })}
                        </summary>
                        {/* The reasons, in plain words, lead; the numbers wait behind "Score details". */}
                        <ul className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-dashed border-border pt-3 text-[0.9375rem] sm:grid-cols-2" aria-label={t("why", { name: first })}>
                          {c.reasons.map((r: string) => (
                            <li key={r} className="flex items-start gap-2">
                              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                              <span>{r}</span>
                            </li>
                          ))}
                        </ul>
                        <details className="group mt-2">
                          <summary className="inline-flex min-h-touch cursor-pointer list-none items-center gap-1 text-sm font-bold">
                            <Icon name="chevronDown" className="h-4 w-4 transition-transform group-open:rotate-180" />
                            {t("scoreDetail", { score: Number(c.score).toFixed(0) })}
                          </summary>
                          <ScoreDetail points={c.points} />
                        </details>
                      </details>
                    </div>
                    <div className="col-span-2 flex flex-row flex-wrap items-center gap-3 sm:col-span-1 sm:flex-col sm:items-end">
                      <span className="text-2xl font-extrabold num">{formatDistanceKm(c.distance_km)}</span>
                      {offered.get(c.user_id) ? (
                        <Badge tone={OFFER_TONE[offered.get(c.user_id)!] ?? "neutral"}>
                          {t("offerStatus", { status: L.status(offered.get(c.user_id)) })}
                        </Badge>
                      ) : (
                        <Button onClick={() => offer.mutate(c.user_id)} disabled={offer.isPending}>
                          {offer.isPending && offer.variables === c.user_id ? t("sending") : t("offer")}
                        </Button>
                      )}
                      <Link href={`/hire/workers/${c.user_id}`} className="inline-flex min-h-touch items-center text-sm font-bold underline sm:mt-auto">
                        {t("viewProfile")}
                      </Link>
                    </div>
                  </Card>
                );
              }}
            />
          )}
        </section>
      ) : null}

      {!instant && applications.data?.items.length ? (
        <section className="space-y-3" aria-labelledby="apps-heading">
          <h2 id="apps-heading" className="text-lg font-semibold">{t("applications")}</h2>
          <StaggerList
            items={applications.data.items}
            getKey={(a) => a.id}
            className="space-y-2"
            renderItem={(a) => (
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {a.display_name}
                    {a.match_score != null ? <span className="ml-2 text-sm font-normal text-muted tabular-nums">{t("matchScore", { score: Number(a.match_score).toFixed(1) })}</span> : null}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
                    <Icon name="star" className="h-3.5 w-3.5 fill-current text-accent" label={tc("rating")} />
                    {Number(a.rating).toFixed(1)}
                    {a.message ? <span className="text-fg">· “{a.message}”</span> : null}
                  </p>
                </div>
                {a.status === "SUBMITTED" && open ? (
                  <Button onClick={() => select.mutate(a.id)} disabled={select.isPending}>{t("hire")}</Button>
                ) : (
                  <Badge tone={a.status === "SELECTED" ? "success" : "neutral"}>{L.status(a.status)}</Badge>
                )}
              </Card>
            )}
          />
        </section>
      ) : null}
    </section>
  );
}
