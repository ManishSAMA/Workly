"use client";
/**
 * Worker home (/worker/dashboard). Shows the motion building blocks working together:
 * counters (AnimatedNumber), a staggered card list (StaggerList), the available-now pulse.
 *
 * Endpoints (when built): GET /worker/profile, GET /jobs (feed), GET /applications.
 * Uses SAMPLE data until the jobs API exists; the note on screen says so.
 */
import { useTranslations } from "next-intl";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { FadeIn } from "@/components/motion/FadeIn";
import { Pulse } from "@/components/motion/Pulse";
import { StaggerList } from "@/components/motion/StaggerList";
import { JobCard, type JobCardData } from "@/components/domain/JobCard";
import { Card } from "@/components/ui/Card";

const SAMPLE_JOBS: JobCardData[] = [
  { id: "s1", title: "Fix leaking kitchen tap", trade: "Plumber", locality: "Sector 14, Gurugram", payPaise: 60000, unit: "job", distanceKm: 1.2 },
  { id: "s2", title: "Install 3 ceiling fans", trade: "Electrician", locality: "DLF Phase 3, Gurugram", payPaise: 90000, unit: "job", distanceKm: 2.8 },
  { id: "s3", title: "Shop wiring, 2 days", trade: "Electrician", locality: "Model Town, Rohtak", payPaise: 80000, unit: "day", distanceKm: 4.4 },
];

export function WorkerDashboardScreen() {
  const t = useTranslations("workerDashboard");
  const stats = [
    { label: t("jobsNearby"), value: 14 },
    { label: t("applications"), value: 3 },
    { label: t("rating"), value: 4.7, format: (n: number) => n.toFixed(1) },
  ];
  return (
    <div className="space-y-8">
      <FadeIn>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t("greeting")}</h1>
            <p className="text-muted">{t("subtitle")}</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-pill bg-success/10 px-3 py-1.5 text-sm font-medium text-success">
            <Pulse /> {t("availableNow")}
          </span>
        </div>
      </FadeIn>

      {/* 1 column on phones, 3 from sm. */}
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => (
          <FadeIn key={s.label} delay={i * 0.05}>
            <Card>
              <p className="text-sm text-muted">{s.label}</p>
              <p className="mt-1 text-3xl font-bold"><AnimatedNumber value={s.value} format={s.format} /></p>
            </Card>
          </FadeIn>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("recentJobs")}</h2>
        <StaggerList
          items={SAMPLE_JOBS}
          getKey={(j) => j.id}
          renderItem={(j) => <JobCard job={j} />}
          className="grid gap-3 md:grid-cols-2"
        />
        <p className="mt-3 text-xs text-muted">{t("sampleNote")}</p>
      </section>
    </div>
  );
}
