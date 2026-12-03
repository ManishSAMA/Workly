"use client";
/**
 * One of the hirer's jobs (/hire/jobs/[jobId]).
 *  - INSTANT: a dispatch panel while the offers are out (polls every 3 s): radar, and each
 *    offered worker with their live answer. The first worker to accept appears under "Hired".
 *    If nobody accepts, the hirer picks from the ranked list below.
 *  - Ranked list: every eligible worker with score, score breakdown bar (with a legend) and
 *    reasons; "Offer job" sends that worker the position.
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
import { RadarRings } from "@/components/motion/RadarRings";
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
import { Link } from "@/i18n/navigation";

/** The six weighted score components (SAD §15.8), in weight order, with their bar colour. */
const PARTS = [
  { key: "skill", color: "bg-brand" },
  { key: "distance", color: "bg-success" },
  { key: "availability", color: "bg-warning" },
  { key: "experience", color: "bg-fg/60" },
  { key: "reputation", color: "bg-danger/70" },
  { key: "wage", color: "bg-muted" },
] as const;

/** Badge colour of each offer answer; the text comes from messages "status". */
const OFFER_TONE: Record<string, "warning" | "success" | "neutral"> = { SENT: "warning", ACCEPTED: "success" };

/** Score breakdown: one bar whose segments are the six weighted components. */
function ScoreBar({ points }: { points: Record<string, number> }) {
  const t = useTranslations("jobDetail");
  const label = PARTS.map((p) => `${t(`parts.${p.key}`)} ${points[p.key] ?? 0}`).join(", ");
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-pill bg-border" role="img" aria-label={t("scoreParts", { parts: label })}>
      {PARTS.map((p) => (
        <span key={p.key} className={p.color} style={{ width: `${points[p.key] ?? 0}%` }} />
      ))}
    </div>
  );
}

function ScoreLegend() {
  const t = useTranslations("jobDetail");
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden="true">
      {PARTS.map((p) => (
        <li key={p.key} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${p.color}`} /> {t(`parts.${p.key}`)}
        </li>
      ))}
    </ul>
  );
}

export function MyJobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const qc = useQueryClient();
  const t = useTranslations("jobDetail");
  const tc = useTranslations("common2");
  const tv = useTranslations("verification");
  const L = useLabels();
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
  const kind = L.status(j.demand_type);

  return (
    <section className="space-y-6">
      <ScreenHeader
        title={j.title}
        description={`${kind} · ${j.locality_name}${position ? ` · ${L.pay(position.pay_paise, position.pay_unit)}` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={j.status === "FILLED" ? "success" : j.status === "CANCELLED" ? "danger" : "brand"}>{L.status(j.status)}</Badge>
            {open && !confirmCancel ? <Button variant="ghost" onClick={() => setConfirmCancel(true)}>{t("cancelJob")}</Button> : null}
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
        <FadeIn>
          <Card className="grid items-center gap-6 overflow-hidden md:grid-cols-[auto_1fr] md:gap-10 md:p-8">
            <RadarRings active label={t("waitingFor", { count: waiting })} />
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">{t("finding")}</h2>
                <p className="mt-1 max-w-prose text-sm text-muted text-pretty">
                  {t("findingBody", { count: offers.length })}
                </p>
              </div>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {offers.map((o) => {
                  return (
                    <li key={o.id ?? o.worker_user_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="truncate">{o.display_name ?? t("worker")}</span>
                      <Badge tone={OFFER_TONE[o.status] ?? "neutral"}>{L.status(o.status)}</Badge>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Card>
        </FadeIn>
      ) : null}
      {instant && d?.dispatch_status === "FALLBACK" ? (
        <Card className="flex items-start gap-3 border-warning/60 bg-warning/5">
          <Icon name="search" className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <p className="text-sm">{t("fallback")}</p>
        </Card>
      ) : null}

      {d?.hired?.length ? (
        <FadeIn>
          <Card className="border-success/40">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Icon name="check" className="h-5 w-5 text-success" /> {t("hired")}
            </h2>
            <ul className="divide-y divide-border">
              {d.hired.map((h: Row) => (
                <li key={h.assignment_id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium">{h.display_name}</span>
                  <Link href={`/hire/assignments/${h.assignment_id}`} className="inline-flex min-h-touch items-center text-sm font-semibold text-brand">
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
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="matches-heading" className="text-lg font-semibold">{t("bestMatches")}</h2>
            <ScoreLegend />
          </div>
          {candidates.data.items.length === 0 ? (
            <Card className="text-sm text-muted">{t("noMatches")}</Card>
          ) : (
            <StaggerList
              items={candidates.data.items}
              getKey={(c) => c.user_id}
              className="grid gap-3 md:grid-cols-2"
              renderItem={(c) => (
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">
                        <span className="mr-1.5 text-muted tabular-nums">#{c.rank}</span>
                        {c.display_name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
                        <span>{c.locality_name}</span>·<span>{formatDistanceKm(c.distance_km)}</span>·
                        <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                          <Icon name="star" className="h-3.5 w-3.5 fill-current text-warning" label={tc("rating")} />
                          {Number(c.rating).toFixed(1)} ({c.review_count})
                        </span>
                      </p>
                    </div>
                    <p className="text-right">
                      <span className="block text-2xl font-bold tabular-nums leading-none">{Number(c.score).toFixed(1)}</span>
                      <span className="text-xs text-muted">{t("match")}</span>
                    </p>
                  </div>
                  {c.verified?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {c.verified.map((k: string) => (
                        <Badge key={k} tone="success">{tv(k)} · {tc("verifiedDemo")}</Badge>
                      ))}
                    </div>
                  ) : null}
                  <ScoreBar points={c.points} />
                  <p className="text-xs text-muted">{c.reasons.join(" · ")}</p>
                  <div className="mt-auto flex items-center gap-3">
                    {offered.get(c.user_id) ? (
                      <Badge tone={OFFER_TONE[offered.get(c.user_id)!] ?? "neutral"}>
                        {t("offerStatus", { status: L.status(offered.get(c.user_id)) })}
                      </Badge>
                    ) : (
                      <Button onClick={() => offer.mutate(c.user_id)} disabled={offer.isPending}>
                        {offer.isPending && offer.variables === c.user_id ? t("sending") : t("offer")}
                      </Button>
                    )}
                    <Link href={`/hire/workers/${c.user_id}`} className="inline-flex min-h-touch items-center text-sm font-semibold text-brand">
                      {t("viewProfile")}
                    </Link>
                  </div>
                </Card>
              )}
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
                    <Icon name="star" className="h-3.5 w-3.5 fill-current text-warning" label={tc("rating")} />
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
