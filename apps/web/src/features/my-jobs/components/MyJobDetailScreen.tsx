"use client";
/**
 * One of the hirer's jobs (/hire/jobs/[jobId]).
 *  - INSTANT: a live dispatch map while the offers are out (polls every 3 s): each offered
 *    worker is a tag at their distance from the job, with their live answer. The first worker to accept appears under "Hired".
 *    If nobody accepts, the hirer picks from the ranked list below.
 *  - Ranked list: every eligible worker, reasons first as a plain checklist; the six score
 *    parts wait behind "Score details". "Offer job" sends that worker the position.
 *  - Applications (project / employment jobs): best match first, "Hire" selects one.
 *  - A draft can be published or deleted; a finished job can be posted again.
 *  - Cancel asks once in a dialog before it calls the API (it cannot be undone).
 * Endpoints: GET /jobs/{id}, GET /jobs/{id}/dispatch, GET /positions/{id}/candidates,
 *            POST /positions/{id}/offers, POST /jobs/{id}/publish|cancel|repost
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { AreaMap, type MapMarker } from "@/components/map";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { cn } from "@/lib/utils";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { ErrorState } from "@/components/ui/ErrorState";
import { useToast } from "@/components/ui/Toast";
import { ApplicationsPanel } from "@/features/candidates";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDistanceKm } from "@/lib/format/distance";
import { api, type Row } from "@/lib/api/marketplace";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";
import { useNow } from "@/hooks/useNow";
import { HOT_MS, mmss } from "@/lib/format/countdown";
import { Link, useRouter } from "@/i18n/navigation";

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

export function MyJobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const qc = useQueryClient();
  const t = useTranslations("jobDetail");
  const tc = useTranslations("common2");
  const tv = useTranslations("verification");
  const L = useLabels();
  const now = useNow(1000);
  const toast = useToast();
  const router = useRouter();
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
  const refresh = () => ["job", "my-jobs", "dispatch", "candidates", "applications"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => toast(L.error(e), "error");
  const offer = useMutation({
    mutationFn: (workerId: string) => api.sendOffer(position!.id, workerId),
    onSuccess: () => { toast(t("offerSent")); refresh(); },
    onError,
  });
  const publish = useMutation({
    mutationFn: () => api.publishJob(jobId),
    onSuccess: () => { toast(t("published")); refresh(); },
    onError,
  });
  const repost = useMutation({
    mutationFn: () => api.repostJob(jobId),
    onSuccess: (copy) => { refresh(); router.push(`/hire/jobs/${copy.id}`); },
    onError,
  });
  const cancel = useMutation({
    mutationFn: () => api.cancelJob(jobId),
    onSuccess: (r) => {
      // A draft is deleted, so there is no page left to show.
      if (r.status === "DELETED") router.replace("/hire/dashboard");
      toast(r.status === "DELETED" ? t("draftDeleted") : t("cancelled"));
      if (r.status === "DELETED") void qc.invalidateQueries({ queryKey: ["my-jobs"] });
      else refresh();
    },
    onError,
  });

  const j = job.data;
  if (job.isError && !j) return <ErrorState error={job.error} onRetry={() => void job.refetch()} />;
  if (!j) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  const d = dispatch.data;
  const draft = j.status === "DRAFT";
  const offers: Row[] = d?.offers ?? [];
  const offered = new Map<string, string>(offers.map((o) => [o.worker_user_id, o.status]));
  const waiting = offers.filter((o) => o.status === "SENT").length;
  const byWorker = new Map<string, Row>((candidates.data?.items ?? []).map((c: Row) => [c.user_id, c]));
  // Asked workers on the map, at their snapped (~500 m) points from the candidates list.
  const offerMarkers: MapMarker[] = offers.flatMap((o) => {
    const c = byWorker.get(o.worker_user_id);
    if (c?.lat == null || c?.lng == null) return [];
    const tone = o.status === "SENT" ? "accent" : o.status === "ACCEPTED" ? "success" : "muted";
    const label = `${(o.display_name ?? t("worker")).split(" ")[0]} · ${formatDistanceKm(Number(c.distance_km))}`;
    return [{ id: String(o.id ?? o.worker_user_id), lat: Number(c.lat), lng: Number(c.lng), label, tone }];
  });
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
            {open ? null : <Badge tone={j.status === "FILLED" ? "success" : ["CANCELLED", "SUSPENDED"].includes(j.status) ? "danger" : "brand"}>{L.status(j.status)}</Badge>}
            {j.status === "DRAFT" ? <Button onClick={() => publish.mutate()} disabled={publish.isPending}>{t("publish")}</Button> : null}
            {open || j.status === "DRAFT" ? (
              <ConfirmButton variant="secondary" title={draft ? t("deleteAsk") : t("cancelAsk")} body={draft ? undefined : t("cancelBody")} confirmLabel={draft ? t("deleteDraft") : t("cancelJob")} onConfirm={() => cancel.mutateAsync()}>
                {draft ? t("deleteDraft") : t("cancelJob")}
              </ConfirmButton>
            ) : null}
            {["COMPLETED", "CANCELLED", "EXPIRED"].includes(j.status) ? <Button variant="secondary" onClick={() => repost.mutate()} disabled={repost.isPending}>{t("repost")}</Button> : null}
          </div>
        }
      />
      {draft ? <Card className="border-warning"><p>{t("draftNote")}</p></Card> : null}
      {j.description || j.photos?.length ? (
        <Card className="space-y-3">
          {j.description ? <p className="max-w-prose whitespace-pre-line text-pretty">{j.description}</p> : null}
          {j.photos?.length ? (
            <ul className="flex flex-wrap gap-2">
              {j.photos.map((p: Row) => (
                // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires
                <li key={p.media_id}><img src={p.url} alt={t("photo")} className="h-28 w-28 rounded-control border border-border object-cover" /></li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {instant && d?.dispatch_status === "ACTIVE" ? (
        <div className="grid overflow-hidden rounded-card border border-fg bg-surface shadow-hard md:grid-cols-[1fr_20rem]">
          {/* Live map (OpenStreetMap): the job and each asked worker at their snapped point. The panel
              beside it and the sr-only list carry the same facts as text. */}
          <div className="relative h-64 border-b border-fg md:h-72 md:border-b-0 md:border-r" aria-hidden="true">
            {j.lat != null && j.lng != null ? (
              <AreaMap
                center={{ lat: Number(j.lat), lng: Number(j.lng) }}
                markers={[...offerMarkers, { id: "you", lat: Number(j.lat), lng: Number(j.lng), label: t("you"), tone: "you" }]}
                fit
              />
            ) : null}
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
                            <Icon name="shield" className="h-3 w-3" /> {tv(k)} · {k === "PHONE" ? L.status("VERIFIED") : tc("verifiedDemo")}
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

      {!instant && !draft ? (
        <section className="space-y-3" aria-labelledby="apps-heading">
          <h2 id="apps-heading" className="display text-2xl">{t("applications")}</h2>
          <ApplicationsPanel jobId={jobId} canHire={open} />
        </section>
      ) : null}
    </section>
  );
}
