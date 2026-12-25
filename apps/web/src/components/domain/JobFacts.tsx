"use client";
/**
 * JobFacts: what a worker needs to decide about a job, shared by the job page and the offer page:
 * pay, place, distance, timing, the description, photos and who is asking. Never the street
 * address: the map shows a point snapped to about 500 m.
 */
import { useTranslations } from "next-intl";
import { AreaMap } from "@/components/map";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { Row } from "@/lib/api/marketplace";
import { formatDistanceKm } from "@/lib/format/distance";
import { useLabels } from "@/lib/i18n/useLabels";

export type HirerCard = { name: string | null; rating: number | null; reviewCount: number; jobsDone?: number; kind?: string | null };

export function JobFacts({ job, hirer }: { job: Row; hirer: HirerCard }) {
  const t = useTranslations("jobFacts");
  const td = useTranslations("demandProfile");
  const L = useLabels();
  const facts: { icon: IconName; text: string }[] = [
    { icon: "pin", text: [job.locality_name, job.distance_km != null ? t("away", { km: formatDistanceKm(Number(job.distance_km)) }) : null].filter(Boolean).join(" · ") },
  ];
  if (job.arrive_within_min) facts.push({ icon: "bolt", text: t("arrive", { min: job.arrive_within_min }) });
  if (job.start_at) facts.push({ icon: "calendar", text: t("starts", { date: L.dateTime(job.start_at) }) });
  if (job.duration_days) facts.push({ icon: "clock", text: t("days", { count: job.duration_days }) });
  if (job.employment_type) facts.push({ icon: "briefcase", text: t.has(`employment.${job.employment_type}`) ? t(`employment.${job.employment_type}`) : L.status(job.employment_type) });
  const checklist: string[] = Array.isArray(job.checklist) ? job.checklist.filter((x: unknown) => typeof x === "string") : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Card className="space-y-4">
          <ul className="space-y-2">
            {facts.map((f) => <li key={f.text} className="flex items-start gap-3"><Icon name={f.icon} className="mt-0.5 h-5 w-5 shrink-0" /> {f.text}</li>)}
          </ul>
          {job.description ? (
            <div className="border-t border-dashed border-border pt-4">
              <h2 className="mb-1 font-bold">{t("about")}</h2>
              <p className="max-w-prose whitespace-pre-line text-pretty">{job.description}</p>
            </div>
          ) : null}
          {checklist.length ? (
            <ul className="space-y-1.5 border-t border-dashed border-border pt-4">
              {checklist.map((c) => <li key={c} className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {c}</li>)}
            </ul>
          ) : null}
        </Card>
        {job.photos?.length ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {job.photos.map((p: Row, i: number) => (
              <li key={p.media_id}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed URL that expires */}
                  <img src={p.url} alt={t("photo", { n: i + 1 })} loading="lazy" className="aspect-square w-full rounded-card border border-border object-cover" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="space-y-4">
        <Card className="space-y-1">
          <p className="text-sm text-muted">{t("hirer")}</p>
          <p className="text-lg font-bold">{hirer.name ?? t("someone")}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            {hirer.rating != null ? (
              <span className="inline-flex items-center gap-1 text-fg num"><Icon name="star" className="h-4 w-4 fill-current text-accent" /> {hirer.rating.toFixed(1)} ({hirer.reviewCount})</span>
            ) : <span>{t("noRating")}</span>}
            {hirer.jobsDone ? <span>· {t("jobsDone", { count: hirer.jobsDone })}</span> : null}
          </p>
          {hirer.kind && td.has(hirer.kind) ? <p className="text-sm text-muted">{td(hirer.kind)}</p> : null}
        </Card>
        {job.lat != null && job.lng != null ? (
          <div className="overflow-hidden rounded-card border border-border">
            <div className="h-48" aria-hidden="true">
              <AreaMap center={{ lat: Number(job.lat), lng: Number(job.lng) }} zoom={14} interactive={false}
                markers={[{ id: "job", lat: Number(job.lat), lng: Number(job.lng), label: job.locality_name, tone: "you" }]} />
            </div>
            <p className="bg-surface px-4 py-2 text-xs text-muted">{t("mapNote")}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
