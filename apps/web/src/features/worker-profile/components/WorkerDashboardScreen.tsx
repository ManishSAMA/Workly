"use client";
/**
 * Worker home (/worker/dashboard): a compact greeting with the on-duty switch (one tap, PUT
 * /worker/availability), the live job offers as the hero, and nearby open jobs from the feed.
 * Endpoints: GET /worker/profile, PUT /worker/availability, GET /offers, GET /jobs?view=feed
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pulse } from "@/components/motion/Pulse";
import { StaggerList } from "@/components/motion/StaggerList";
import { JobCard } from "@/components/domain/JobCard";
import { CreateProfile, useWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ErrorState } from "@/components/ui/ErrorState";
import { useToast } from "@/components/ui/Toast";
import { OffersPanel } from "@/features/offers";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { useLabels } from "@/lib/i18n/useLabels";
import { Skeleton } from "@/components/ui/Skeleton";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

export function WorkerDashboardScreen() {
  const t = useTranslations("workerDashboard");
  const L = useLabels();
  const profile = useWorkerProfile();
  const toast = useToast();
  const qc = useQueryClient();
  const offers = useQuery({ queryKey: ["offers"], queryFn: api.offers, refetchInterval: 5000 });
  const duty = useMutation({
    mutationFn: (v: boolean) => api.setAvailability(v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["worker-profile"] }),
    onError: (e) => toast(L.error(e), "error"),
  });
  const feed = useQuery({ queryKey: ["job-feed"], queryFn: api.jobFeed, enabled: Boolean(profile.data) });
  const p = profile.data;

  if (profile.isError && !p) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  if (profile.isSuccess && !p) return <CreateProfile />;
  if (profile.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-2/3" />
        <div className="grid grid-cols-3 gap-2 sm:gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-card" />)}</div>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const urgent = (offers.data?.items ?? []).filter((o) => o.status === "SENT" && o.via_dispatch).length;
  const rating = p?.reputation?.smoothed_score ?? null;
  const done = p?.reputation?.completed_assignments ?? 0;
  const on = Boolean(p?.available_now);
  return (
    <div className="space-y-6">
      {/* Compact header: who, what is urgent, and the one daily ritual (going on duty). The offers stay the hero. */}
      <header>
        <h1 className="display text-4xl">
          {t("greeting")}
          {p ? `, ${p.display_name.split(" ")[0]}` : ""}
        </h1>
        <p className="mt-1 text-muted">{t.rich("urgent", { count: urgent, b: (c) => <b className="text-fg">{c}</b> })}</p>
      </header>
      <div className="flex items-center gap-4 rounded-card border border-fg bg-surface p-3 pr-4 shadow-hard">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t("dutyLabel")}
          disabled={duty.isPending}
          onClick={() => duty.mutate(!on)}
          className={cn(
            "relative h-10 w-[4.5rem] shrink-0 rounded-full border border-fg transition-colors duration-200 disabled:opacity-60",
            on ? "bg-success" : "bg-surface-2",
          )}
        >
          <span
            className={cn(
              "absolute top-1 h-7 w-7 rounded-full border border-fg bg-surface transition-[left] duration-200 ease-standard",
              on ? "left-[calc(100%-2rem)]" : "left-1",
            )}
          />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-extrabold">
            {on ? <Pulse /> : null}
            {on ? t("onDuty") : t("offDuty")}
          </p>
          <p className="text-sm text-muted">{on ? t("onDutyHint") : t("offDutyHint")}</p>
        </div>
        <div className="text-right text-sm num">
          {rating != null ? (
            <p className="flex items-center justify-end gap-1 font-extrabold">
              {rating.toFixed(1)} <Icon name="star" className="h-4 w-4 fill-current text-accent" label={t("rating")} />
            </p>
          ) : null}
          <p className="text-muted">{t("jobsCount", { n: done })}</p>
        </div>
      </div>

      <ActiveWork />
      {p && p.publication_state !== "PUBLISHED" ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-warning">
          <p className="font-semibold">{t("notPublished")}</p>
          <Link href="/worker/profile" className={buttonStyles("primary")}>{t("toPublish")}</Link>
        </Card>
      ) : null}
      <OffersPanel />

      <section>
        <h2 className="display mb-3 text-2xl">{t("recentJobs")}</h2>
        {feed.isSuccess && feed.data.items.length === 0 ? <p className="text-muted">{t("noJobs")}</p> : null}
        <StaggerList
          items={(feed.data?.items ?? []).slice(0, 4)}
          getKey={(j) => j.position_id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Link href={`/worker/jobs/${j.job_id}`} className="block h-full">
              <JobCard
                job={{
                  id: j.position_id,
                  title: j.title,
                  trade: j.trade_label ?? L.status(j.trade_code),
                  locality: j.locality_name,
                  payPaise: j.pay_paise,
                  unit: L.unit(j.pay_unit),
                  distanceKm: Number(j.distance_km),
                }}
              />
            </Link>
          )}
        />
      </section>
    </div>
  );
}

/** Work the person is hired for right now, one tap from its next step. */
function ActiveWork() {
  const L = useLabels();
  const q = useQuery({ queryKey: ["assignments"], queryFn: api.assignments, refetchInterval: 30_000 });
  const live = (q.data?.items ?? []).filter((a) => a.my_role === "WORKER" && ["CONFIRMED", "IN_PROGRESS"].includes(a.status));
  return live.map((a) => (
    <Link key={a.id} href={`/worker/assignments/${a.id}`} className="block">
      <Card className="lift flex items-center justify-between gap-3 border-fg">
        <span className="min-w-0"><b className="block truncate">{a.title}</b><span className="text-sm text-muted">{a.hirer_name} · {a.locality_name}</span></span>
        <Badge tone="success">{L.status(a.status)}</Badge>
      </Card>
    </Link>
  ));
}
