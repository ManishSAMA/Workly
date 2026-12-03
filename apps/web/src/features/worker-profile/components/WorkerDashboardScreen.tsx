"use client";
/**
 * Worker home (/worker/dashboard): rating and work counters, open job offers (live), and the
 * nearest open jobs from the feed.
 * Endpoints: GET /worker/profile, GET /offers, GET /jobs?view=feed
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { FadeIn } from "@/components/motion/FadeIn";
import { Pulse } from "@/components/motion/Pulse";
import { StaggerList } from "@/components/motion/StaggerList";
import { JobCard } from "@/components/domain/JobCard";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { OffersPanel } from "@/features/offers";
import { ApiError } from "@/lib/api/errors";
import { api } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { humanize } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

export function WorkerDashboardScreen() {
  const t = useTranslations("workerDashboard");
  const profile = useQuery({
    queryKey: ["worker-profile"],
    queryFn: () => api.workerProfile().catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
  });
  const feed = useQuery({ queryKey: ["job-feed"], queryFn: api.jobFeed, enabled: Boolean(profile.data) });
  const p = profile.data;

  if (profile.isSuccess && !p) {
    return (
      <EmptyState
        title="Create your worker profile"
        body="Add your trade, skills and area so hirers near you can find you."
        action={<Link href="/worker/profile"><Button>Create profile</Button></Link>}
      />
    );
  }
  if (profile.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-2/3" />
        <div className="grid grid-cols-3 gap-2 sm:gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const stats = [
    { label: t("rating"), value: p?.reputation?.smoothed_score ?? 4, format: (n: number) => n.toFixed(2) },
    { label: "Reviews", value: p?.reputation?.review_count ?? 0 },
    { label: "Jobs done", value: p?.reputation?.completed_assignments ?? 0 },
  ];
  return (
    <div className="space-y-8">
      <FadeIn>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
              {t("greeting")}
              {p ? `, ${p.display_name}` : ""}
            </h1>
            <p className="text-muted">{t("subtitle")}</p>
          </div>
          {p?.available_now ? (
            <span className="inline-flex items-center gap-2 rounded-pill bg-success/10 px-3 py-1.5 text-sm font-medium text-success">
              <Pulse /> {t("availableNow")}
            </span>
          ) : (
            <Link href="/worker/profile" className="inline-flex min-h-touch items-center text-sm font-semibold text-brand underline-offset-4 hover:underline">Go available now →</Link>
          )}
        </div>
      </FadeIn>

      {/* Three across even on phones: the numbers are short, and stacking them pushes offers below the fold. */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {stats.map((s, i) => (
          <FadeIn key={s.label} delay={i * 0.05}>
            <Card className="p-3 sm:p-5">
              <p className="text-xs text-muted sm:text-sm">{s.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                <AnimatedNumber value={s.value} format={s.format} />
              </p>
            </Card>
          </FadeIn>
        ))}
      </div>

      <OffersPanel />

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("recentJobs")}</h2>
        <StaggerList
          items={(feed.data?.items ?? []).slice(0, 4)}
          getKey={(j) => j.position_id}
          className="grid gap-3 md:grid-cols-2"
          renderItem={(j) => (
            <Link href="/worker/jobs">
              <JobCard
                job={{
                  id: j.position_id,
                  title: j.title,
                  trade: humanize(j.trade_code),
                  locality: j.locality_name,
                  payPaise: j.pay_paise,
                  unit: j.pay_unit === "MONTH" ? "month" : j.pay_unit === "DAY" ? "day" : "job",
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
