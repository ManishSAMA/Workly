"use client";
/**
 * One of the hirer's jobs (/hire/jobs/[jobId]).
 *  - INSTANT: radar while the 5 offers are out (polls every 3 s); the first worker to accept
 *    appears under "Hired". If nobody accepts, the hirer picks from the ranked list below.
 *  - Ranked list: every eligible worker with score, score breakdown bar and reasons; "Offer"
 *    sends that worker the position.
 *  - Applications (project / employment jobs): best match first, "Hire" selects one.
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
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";
import { api, errorText, type Row } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

const BAR: Record<string, string> = {
  skill: "bg-brand", distance: "bg-success", availability: "bg-warning", experience: "bg-fg/60", reputation: "bg-danger/70", wage: "bg-muted",
};

/** Score breakdown: one bar whose segments are the six weighted components (SAD §15.8). */
function ScoreBar({ points }: { points: Record<string, number> }) {
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-pill bg-border" aria-hidden="true">
      {Object.entries(points).map(([k, v]) => (
        <span key={k} className={BAR[k]} style={{ width: `${v}%` }} title={`${k}: ${v}`} />
      ))}
    </div>
  );
}

export function MyJobDetailScreen() {
  const { jobId } = useParams<{ jobId: string }>();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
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
    onSuccess: () => { setNote("Offer sent. The worker gets a notification."); refresh(); },
    onError: (e) => setNote(errorText(e)),
  });
  const select = useMutation({
    mutationFn: api.selectApplication,
    onSuccess: () => { setNote("Hired."); refresh(); },
    onError: (e) => setNote(errorText(e)),
  });
  const cancel = useMutation({ mutationFn: () => api.cancelJob(jobId), onSuccess: refresh, onError: (e) => setNote(errorText(e)) });

  const j = job.data;
  if (!j) return null;
  const d = dispatch.data;
  const offered = new Map<string, string>((d?.offers ?? []).map((o: Row) => [o.worker_user_id, o.status]));

  return (
    <section className="space-y-6">
      <ScreenHeader
        title={j.title}
        description={`${j.demand_type} · ${j.locality_name}${position ? ` · ${formatPaise(position.pay_paise)} / ${position.pay_unit.toLowerCase()}` : ""}`}
        action={
          <div className="flex items-center gap-2">
            <Badge tone={j.status === "FILLED" ? "success" : "brand"}>{j.status}</Badge>
            {open ? <Button variant="ghost" onClick={() => cancel.mutate()}>Cancel job</Button> : null}
          </div>
        }
      />
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}

      {instant && d?.dispatch_status === "ACTIVE" ? (
        <FadeIn className="flex flex-col items-center gap-2 text-center">
          <RadarRings active label={`Waiting for ${d.offers.filter((o: Row) => o.status === "SENT").length} workers…`} />
          <p className="max-w-md text-sm text-muted">We offered this job to the best matches nearby. The first to accept gets it.</p>
        </FadeIn>
      ) : null}
      {instant && d?.dispatch_status === "FALLBACK" ? (
        <Card className="border-warning">No one accepted yet. Pick a worker from the ranked list below.</Card>
      ) : null}

      {d?.hired?.length ? (
        <Card>
          <h2 className="mb-2 font-semibold">Hired</h2>
          <ul className="space-y-2">
            {d.hired.map((h: Row) => (
              <li key={h.assignment_id} className="flex items-center justify-between gap-2">
                <span>{h.display_name}</span>
                <Link href={`/hire/assignments/${h.assignment_id}`} className="text-sm font-semibold text-brand">Open →</Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {open && candidates.data ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Best matches</h2>
          <StaggerList
            items={candidates.data.items}
            getKey={(c) => c.user_id}
            className="grid gap-3 md:grid-cols-2"
            renderItem={(c) => (
              <Card className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">#{c.rank} {c.display_name}</p>
                    <p className="text-sm text-muted">
                      {c.locality_name} · {formatDistanceKm(c.distance_km)} · ★ {c.rating} ({c.review_count})
                    </p>
                  </div>
                  <span className="text-2xl font-bold">{c.score}</span>
                </div>
                <ScoreBar points={c.points} />
                <p className="text-xs text-muted">{c.reasons.join(" · ")}</p>
                <div className="flex items-center gap-2">
                  {offered.get(c.user_id) ? (
                    <Badge tone="warning">Offer {offered.get(c.user_id)!.toLowerCase()}</Badge>
                  ) : (
                    <Button onClick={() => offer.mutate(c.user_id)} disabled={offer.isPending}>Offer job</Button>
                  )}
                  <Link href={`/hire/workers/${c.user_id}`} className="text-sm text-brand">Profile</Link>
                </div>
              </Card>
            )}
          />
        </section>
      ) : null}

      {!instant && applications.data?.items.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Applications</h2>
          {applications.data.items.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{a.display_name} {a.match_score != null ? `· score ${a.match_score}` : ""}</p>
                <p className="text-sm text-muted">{a.message ?? ""} ★ {Number(a.rating).toFixed(2)}</p>
              </div>
              {a.status === "SUBMITTED" && open ? (
                <Button onClick={() => select.mutate(a.id)} disabled={select.isPending}>Hire</Button>
              ) : (
                <Badge>{a.status}</Badge>
              )}
            </Card>
          ))}
        </section>
      ) : null}
    </section>
  );
}
