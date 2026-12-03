"use client";
/**
 * The worker's open job offers with Accept / Decline. Polls every 5 s, because instant offers
 * expire in 10 minutes and the first worker to accept gets the job.
 * Instant offers show a live countdown and a draining time bar: the one moment on the worker
 * side where speed matters. Expired offers drop out of the list on the next tick.
 * Endpoints: GET /offers, POST /offers/{id}/accept|decline
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pulse } from "@/components/motion/Pulse";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNow } from "@/hooks/useNow";
import { formatTimeLeft } from "@/lib/format/dates";
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";
import { api, errorText } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

const INSTANT_TTL_MS = 10 * 60 * 1000; // matches the API's instant offer lifetime

export function OffersPanel() {
  const qc = useQueryClient();
  const now = useNow(1000);
  const [note, setNote] = useState<{ text: string; won?: boolean } | null>(null);
  const offers = useQuery({ queryKey: ["offers"], queryFn: api.offers, refetchInterval: 5000 });
  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api.respondOffer(id, accept),
    onSuccess: (r) => {
      setNote(r.status === "ACCEPTED" ? { text: "You got the job!", won: true } : { text: "Offer declined." });
      qc.invalidateQueries({ queryKey: ["offers"] });
    },
    onError: (e) => {
      setNote({ text: errorText(e) });
      qc.invalidateQueries({ queryKey: ["offers"] });
    },
  });
  const open = (offers.data?.items ?? []).filter((o) => o.status === "SENT" && new Date(o.expires_at).getTime() > now);

  return (
    <section className="space-y-3" aria-labelledby="offers-heading">
      <h2 id="offers-heading" className="flex items-center gap-2 text-lg font-semibold">
        {open.length ? <Pulse /> : null} Job offers
        {open.length ? <span className="text-sm font-normal text-muted">({open.length})</span> : null}
      </h2>
      {note ? (
        <p role="status" className={note.won ? "font-semibold text-success" : "text-sm text-muted"}>
          {note.text}{" "}
          {note.won ? (
            <Link href="/worker/assignments" className="text-brand underline underline-offset-4">
              Open My work for the address and phone number
            </Link>
          ) : null}
        </p>
      ) : null}
      {offers.isSuccess && open.length === 0 ? (
        <EmptyState
          icon="bell"
          title="No open offers"
          body="Turn on “Available now” in your profile. Instant jobs near you then arrive here."
        />
      ) : (
        <StaggerList
          items={open}
          getKey={(o) => o.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(o) => {
            const leftMs = new Date(o.expires_at).getTime() - now;
            const busy = respond.isPending && respond.variables?.id === o.id;
            return (
              <Card className={`flex h-full flex-col gap-3 ${o.via_dispatch ? "border-warning/50" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold leading-snug">{o.title}</h3>
                  <Badge tone={o.via_dispatch ? "warning" : "brand"}>{o.via_dispatch ? "Instant" : "Offer"}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {o.locality_name}
                  {o.distance_km != null ? ` · ${formatDistanceKm(Number(o.distance_km))}` : ""} · from {o.hirer_name ?? "a hirer"}
                </p>
                <p className="text-lg font-bold tabular-nums">
                  {formatPaise(o.pay_paise)} <span className="text-sm font-normal text-muted">/ {String(o.pay_unit).toLowerCase()}</span>
                </p>
                {o.via_dispatch ? (
                  <div className="space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-pill bg-border" aria-hidden="true">
                      <div
                        className="h-full rounded-pill bg-warning transition-[width] duration-1000 ease-linear"
                        style={{ width: `${Math.max(0, Math.min(100, (leftMs / INSTANT_TTL_MS) * 100))}%` }}
                      />
                    </div>
                    <p className="text-xs font-medium text-warning tabular-nums">
                      {formatTimeLeft(o.expires_at, now)} left · first to accept gets the job
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted">Expires in {formatTimeLeft(o.expires_at, now)}</p>
                )}
                <div className="mt-auto flex gap-2">
                  <Button onClick={() => respond.mutate({ id: o.id, accept: true })} disabled={respond.isPending} className="flex-1 sm:flex-none">
                    {busy && respond.variables?.accept ? "Accepting…" : "Accept"}
                  </Button>
                  <Button variant="secondary" onClick={() => respond.mutate({ id: o.id, accept: false })} disabled={respond.isPending}>
                    Decline
                  </Button>
                </div>
              </Card>
            );
          }}
        />
      )}
    </section>
  );
}
