"use client";
/**
 * The worker's open job offers with Accept / Decline. Polls every 5 s, because instant offers
 * expire in 10 minutes and the first worker to accept gets the job.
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
import { formatDistanceKm } from "@/lib/format/distance";
import { formatPaise } from "@/lib/format/money";
import { api, errorText } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";

export function OffersPanel() {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const offers = useQuery({ queryKey: ["offers"], queryFn: api.offers, refetchInterval: 5000 });
  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api.respondOffer(id, accept),
    onSuccess: (r) => {
      setNote(r.status === "ACCEPTED" ? "You got the job! Open My work for the address and contact." : "Offer declined.");
      qc.invalidateQueries({ queryKey: ["offers"] });
    },
    onError: (e) => {
      setNote(errorText(e));
      qc.invalidateQueries({ queryKey: ["offers"] });
    },
  });
  const open = (offers.data?.items ?? []).filter((o) => o.status === "SENT");

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {open.length ? <Pulse /> : null} Job offers
      </h2>
      {note ? (
        <p role="status" className="text-sm text-muted">
          {note} {note.startsWith("You got") ? <Link href="/worker/assignments" className="font-semibold text-brand">My work →</Link> : null}
        </p>
      ) : null}
      {open.length === 0 ? (
        <EmptyState title="No open offers" body="Switch on “Available now” in your profile to get instant job offers." />
      ) : (
        <StaggerList
          items={open}
          getKey={(o) => o.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(o) => (
            <Card className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{o.title}</h3>
                <Badge tone={o.via_dispatch ? "warning" : "brand"}>{o.via_dispatch ? "Instant" : "Offer"}</Badge>
              </div>
              <p className="text-sm text-muted">
                {o.locality_name}
                {o.distance_km != null ? ` · ${formatDistanceKm(Number(o.distance_km))}` : ""} · from {o.hirer_name ?? "a hirer"}
              </p>
              <p className="text-lg font-bold">
                {formatPaise(o.pay_paise)} <span className="text-sm font-normal text-muted">/ {String(o.pay_unit).toLowerCase()}</span>
              </p>
              <p className="text-xs text-muted">Expires {new Date(o.expires_at).toLocaleTimeString("en-IN")}</p>
              <div className="flex gap-2">
                <Button onClick={() => respond.mutate({ id: o.id, accept: true })} disabled={respond.isPending}>
                  Accept
                </Button>
                <Button variant="secondary" onClick={() => respond.mutate({ id: o.id, accept: false })} disabled={respond.isPending}>
                  Decline
                </Button>
              </div>
            </Card>
          )}
        />
      )}
    </section>
  );
}
