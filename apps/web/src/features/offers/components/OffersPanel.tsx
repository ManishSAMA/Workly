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
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { useToast } from "@/components/ui/Toast";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNow } from "@/hooks/useNow";
import { HOT_MS, mmss } from "@/lib/format/countdown";
import { formatDistanceKm } from "@/lib/format/distance";
import { api } from "@/lib/api/marketplace";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const INSTANT_TTL_MS = 10 * 60 * 1000; // matches the API's instant offer lifetime

export function OffersPanel() {
  const qc = useQueryClient();
  const t = useTranslations("offers");
  const L = useLabels();
  const toast = useToast();
  const now = useNow(1000);
  const [note, setNote] = useState<{ text: string; won?: boolean } | null>(null);
  const offers = useQuery({ queryKey: ["offers"], queryFn: api.offers, refetchInterval: 5000 });
  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api.respondOffer(id, accept),
    onSuccess: (r) => {
      setNote(r.status === "ACCEPTED" ? { text: t("won"), won: true } : { text: t("declined") });
      qc.invalidateQueries({ queryKey: ["offers"] });
      qc.invalidateQueries({ queryKey: ["assignments"] });
    },
    onError: (e) => {
      setNote(null);
      toast(L.error(e), "error");
      qc.invalidateQueries({ queryKey: ["offers"] });
    },
  });
  const open = (offers.data?.items ?? []).filter((o) => o.status === "SENT" && new Date(o.expires_at).getTime() > now);

  return (
    <section className="space-y-3" aria-labelledby="offers-heading">
      <h2 id="offers-heading" className="display flex items-center gap-2 text-2xl">
        {open.length ? <Pulse /> : null} {t("title")}
        {open.length ? <span className="ml-auto font-sans text-sm font-semibold normal-case text-muted [font-stretch:100%]">{t("waiting", { n: open.length })}</span> : null}
      </h2>
      {note ? (
        <p role="status" className={note.won ? "font-semibold text-success" : "text-sm text-muted"}>
          {note.text}{" "}
          {note.won ? (
            <Link href="/worker/assignments" className="font-bold underline underline-offset-4">
              {t("openWork")}
            </Link>
          ) : null}
        </p>
      ) : null}
      {offers.isError && !offers.data ? <ErrorState error={offers.error} onRetry={() => void offers.refetch()} /> : null}
      {offers.isSuccess && open.length === 0 ? (
        <EmptyState
          icon="bell"
          title={t("emptyTitle")}
          body={t("emptyBody")}
        />
      ) : (
        <StaggerList
          items={open}
          getKey={(o) => o.id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(o) => {
            const leftMs = new Date(o.expires_at).getTime() - now;
            const busy = respond.isPending && respond.variables?.id === o.id;
            const pct = Math.max(0, Math.min(100, (leftMs / INSTANT_TTL_MS) * 100));
            const hot = o.via_dispatch && leftMs < HOT_MS;
            return (
              <Card
                className={cn(
                  "flex h-full flex-col p-0",
                  o.via_dispatch ? cn("overflow-hidden border-2 shadow-hard", hot ? "border-warning" : "border-fg") : "",
                )}
              >
                {o.via_dispatch ? (
                  <p className={cn("flex items-center justify-between gap-3 border-b border-fg px-4 py-2 font-mono text-xs font-bold uppercase", hot ? "animate-hot bg-warning text-surface" : "bg-accent text-accent-fg")}>
                    <span>{t("instantBand")}</span>
                    <span className="flex items-center gap-1 text-sm num">
                      <Icon name="clock" className="h-4 w-4" /> {mmss(leftMs)}
                    </span>
                  </p>
                ) : null}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xl font-extrabold leading-snug"><Link href={`/worker/offers/${o.id}`} className="underline decoration-1 underline-offset-4 hover:decoration-2">{o.title}</Link></h3>
                    {o.via_dispatch ? null : <Badge>{t("offer")}</Badge>}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    <span className="flex items-center gap-1"><Icon name="pin" className="h-4 w-4" />{o.locality_name}</span>
                    {o.distance_km != null ? <span className="num">{formatDistanceKm(Number(o.distance_km))}</span> : null}
                    <span>{t("from", { name: o.hirer_name ?? t("aHirer") })}</span>
                  </p>
                  <p className="text-3xl font-extrabold num">{L.pay(o.pay_paise, o.pay_unit)}</p>
                  {o.via_dispatch ? (
                    <div className="h-2.5 overflow-hidden rounded-[3px] border border-fg bg-surface" role="progressbar" aria-label={t("leftInstant", { left: L.timeLeft(o.expires_at, now) })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
                      <div className={cn("h-full transition-[width] duration-1000 ease-linear", hot ? "bg-warning" : "bg-accent")} style={{ width: `${pct}%` }} />
                    </div>
                  ) : (
                    <p className="text-xs text-muted">{t("expiresIn", { left: L.timeLeft(o.expires_at, now) })}</p>
                  )}
                  <div className="mt-auto flex gap-2 pt-2">
                    <Button variant={o.via_dispatch ? "accent" : "primary"} onClick={() => respond.mutate({ id: o.id, accept: true })} disabled={respond.isPending} className="min-h-[3.25rem] flex-1 text-base">
                      <Icon name="check" className="h-5 w-5" />
                      {busy && respond.variables?.accept ? t("accepting") : t("accept")}
                    </Button>
                    <Button variant="secondary" onClick={() => respond.mutate({ id: o.id, accept: false })} disabled={respond.isPending} className="min-h-[3.25rem]">
                      {t("decline")}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          }}
        />
      )}
    </section>
  );
}
