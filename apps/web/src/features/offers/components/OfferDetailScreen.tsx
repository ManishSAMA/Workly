"use client";
/**
 * One offer (/worker/offers/[offerId]): the whole job, the time left, and Accept or Not now.
 * Accepting leads straight to the hire, with the address and the phone number.
 * Endpoints: GET /offers/{id}, POST /offers/{id}/accept|decline
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { JobFacts } from "@/components/domain/JobFacts";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { useToast } from "@/components/ui/Toast";
import { SafetyActions } from "@/features/safety";
import { useNow } from "@/hooks/useNow";
import { api } from "@/lib/api/marketplace";
import { HOT_MS, mmss } from "@/lib/format/countdown";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";
import { Link, useRouter } from "@/i18n/navigation";

export function OfferDetailScreen() {
  const { offerId } = useParams<{ offerId: string }>();
  const t = useTranslations("offers");
  const L = useLabels();
  const now = useNow(1000);
  const toast = useToast();
  const router = useRouter();
  const qc = useQueryClient();
  const offer = useQuery({ queryKey: ["offer", offerId], queryFn: () => api.offer(offerId), refetchInterval: (q) => (q.state.data?.status === "SENT" ? 10_000 : false) });
  const respond = useMutation({
    mutationFn: (accept: boolean) => api.respondOffer(offerId, accept),
    onSuccess: (r, accepted) => {
      toast(accepted ? t("won") : t("declined"));
      for (const k of ["offers", "offer", "assignments"]) void qc.invalidateQueries({ queryKey: [k] });
      router.replace(accepted && r.assignment_id ? `/worker/assignments/${r.assignment_id}` : accepted ? "/worker/assignments" : "/worker/dashboard");
    },
    onError: (e) => { toast(L.error(e), "error"); void qc.invalidateQueries({ queryKey: ["offer", offerId] }); },
  });
  return (
    <QueryState query={offer}>
      {(o) => {
        const leftMs = new Date(o.expires_at).getTime() - now;
        const open = o.status === "SENT" && leftMs > 0;
        const status = o.status === "SENT" && leftMs <= 0 ? "EXPIRED" : o.status;
        const hot = o.via_dispatch && leftMs < HOT_MS;
        return (
          <section className="space-y-6">
            <ScreenHeader title={o.title} description={o.via_dispatch ? t("instantBand") : t("offer")} action={open ? null : <Badge tone={status === "ACCEPTED" ? "success" : "neutral"}>{L.status(status)}</Badge>} />
            <Card className={cn("space-y-4 border-fg shadow-hard", open && hot && "border-warning")}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="text-4xl font-extrabold num">{L.pay(o.pay_paise, o.pay_unit)}</p>
                {open ? (
                  <p className={cn("flex items-center gap-1.5 font-mono font-bold num", hot && "text-warning")}>
                    <Icon name="clock" /> {o.via_dispatch ? mmss(leftMs) : t("expiresIn", { left: L.timeLeft(o.expires_at, now) })}
                  </p>
                ) : null}
              </div>
              {open ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant={o.via_dispatch ? "accent" : "primary"} className="min-h-14 flex-1 text-base" disabled={respond.isPending} onClick={() => respond.mutate(true)}>
                    <Icon name="check" /> {respond.isPending && respond.variables ? t("accepting") : t("accept")}
                  </Button>
                  <Button variant="secondary" className="min-h-14" disabled={respond.isPending} onClick={() => respond.mutate(false)}>{t("decline")}</Button>
                </div>
              ) : o.assignment_id ? (
                <Link href={`/worker/assignments/${o.assignment_id}`} className={buttonStyles("primary")}>{t("openAssignment")}</Link>
              ) : <p className="text-muted">{t("closedNote")}</p>}
            </Card>
            <JobFacts job={o} hirer={{ name: o.hirer_name || null, rating: o.hirer_rating, reviewCount: o.hirer_review_count }} />
            <SafetyActions target={{ type: "JOB", id: o.job_id }} person={{ id: o.hirer_user_id, name: o.hirer_name || t("aHirer") }} onBlocked={() => router.push("/worker/dashboard")} />
          </section>
        );
      }}
    </QueryState>
  );
}
