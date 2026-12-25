"use client";
/**
 * Find jobs (/worker/jobs): open projects and job openings in the worker's trades, nearest first.
 * Each card opens the whole job, where the worker applies. Instant jobs come as offers instead.
 * Endpoint: GET /jobs?view=feed
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { WithWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Row } from "@/lib/api/marketplace";
import { formatDistanceKm } from "@/lib/format/distance";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function JobFeedScreen() {
  const t = useTranslations("jobFeed");
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")}
        action={<Link href="/worker/applications" className={buttonStyles("secondary")}>{t("myApplications")}</Link>} />
      <WithWorkerProfile>{(p) => <Feed published={p.publication_state === "PUBLISHED"} />}</WithWorkerProfile>
    </section>
  );
}

function Feed({ published }: { published: boolean }) {
  const t = useTranslations("jobFeed");
  const L = useLabels();
  const [kind, setKind] = useState<"ALL" | "PROJECT" | "EMPLOYMENT">("ALL");
  const feed = useQuery({ queryKey: ["job-feed"], queryFn: api.jobFeed, refetchInterval: 60_000 });
  return (
    <QueryState query={feed}>
      {({ items }) => {
        if (items.length === 0) {
          return published
            ? <EmptyState icon="briefcase" title={t("emptyTitle")} body={t("emptyWait")} />
            : <EmptyState icon="briefcase" title={t("emptyTitle")} body={t("emptyBody")} action={<Link href="/worker/profile" className={buttonStyles("primary")}>{t("toProfile")}</Link>} />;
        }
        const shown = items.filter((j) => kind === "ALL" || j.demand_type === kind);
        return (
          <div className="space-y-4">
            <Tabs label={t("title")} value={kind} onChange={setKind} options={[
              { key: "ALL", label: t("all") }, { key: "PROJECT", label: L.status("PROJECT") }, { key: "EMPLOYMENT", label: L.status("EMPLOYMENT") },
            ]} />
            {shown.length === 0 ? <p className="text-muted">{t("noneOfKind")}</p> : null}
            <StaggerList items={shown} getKey={(j) => j.position_id} className="grid gap-3 md:grid-cols-2" renderItem={(j) => <JobTile j={j} />} />
          </div>
        );
      }}
    </QueryState>
  );
}

function JobTile({ j }: { j: Row }) {
  const t = useTranslations("jobFeed");
  const L = useLabels();
  return (
    <Link href={`/worker/jobs/${j.job_id}`} className="block h-full">
      <Card className="lift flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-bold leading-snug">{j.title}</h2>
          <Badge>{L.status(j.demand_type)}</Badge>
        </div>
        <p className="text-sm text-muted num">{j.locality_name} · {formatDistanceKm(Number(j.distance_km))} · {t("openings", { count: j.openings - j.filled_count })}</p>
        <div className="mt-auto flex items-end justify-between gap-3">
          <p className="text-xl font-extrabold num">{L.pay(j.pay_paise, j.pay_unit)}</p>
          {j.my_application_status ? <Badge tone="success">{t("appliedBadge", { status: L.status(j.my_application_status) })}</Badge> : null}
        </div>
      </Card>
    </Link>
  );
}
