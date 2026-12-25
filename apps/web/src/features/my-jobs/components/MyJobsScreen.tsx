"use client";
/**
 * The hirer's jobs (/hire/dashboard and /hire/jobs). The dashboard first shows what waits for the
 * hirer (work to confirm, drafts to finish), then the running jobs; /hire/jobs lists everything.
 * Endpoints: GET /jobs?view=mine, GET /assignments
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const TONE: Record<string, "success" | "warning" | "brand" | "neutral" | "danger"> = {
  OPEN: "brand", PARTIALLY_FILLED: "warning", FILLED: "success", COMPLETED: "success", CANCELLED: "danger", SUSPENDED: "danger", DRAFT: "neutral",
};
const GROUPS = {
  running: ["OPEN", "PARTIALLY_FILLED", "FILLED"],
  drafts: ["DRAFT"],
  past: ["COMPLETED", "CANCELLED", "EXPIRED", "CLOSED", "SUSPENDED"],
} as const;
type Group = keyof typeof GROUPS;
const inGroup = (g: Group) => (j: Row) => (GROUPS[g] as readonly string[]).includes(j.status);

export function MyJobsScreen({ hire = false }: { hire?: boolean }) {
  const t = useTranslations("myJobs");
  const tn = useTranslations("nav");
  const [tab, setTab] = useState<Group>("running");
  const jobs = useQuery({ queryKey: ["my-jobs"], queryFn: api.myJobs, refetchInterval: 30_000 });
  const post = <Link href="/hire/jobs/new" className={buttonStyles("primary")}><Icon name="plus" /> {tn("postJob")}</Link>;
  return (
    <section className="space-y-6">
      <ScreenHeader title={hire ? t("hireTitle") : t("title")} description={t("description")}
        action={<div className="flex flex-wrap gap-2">{hire ? <Link href="/hire/workers" className={buttonStyles("secondary")}><Icon name="search" /> {tn("findWorkers")}</Link> : null}{post}</div>} />
      {hire ? <ToConfirm /> : null}
      <QueryState query={jobs}>
        {({ items }) => {
          if (items.length === 0) return <EmptyState icon="briefcase" title={t("emptyTitle")} body={t("emptyBody")} action={post} />;
          const shown = items.filter(inGroup(tab));
          return (
            <div className="space-y-4">
              <Tabs label={t("title")} value={tab} onChange={setTab} options={(Object.keys(GROUPS) as Group[]).map((g) => ({ key: g, label: t(g), count: items.filter(inGroup(g)).length }))} />
              {shown.length === 0 ? <EmptyState icon="briefcase" title={t(`${tab}Empty`)} /> : null}
              <StaggerList items={shown} getKey={(j) => j.id} className="grid gap-3 md:grid-cols-2" renderItem={(j) => <JobTile j={j} />} />
            </div>
          );
        }}
      </QueryState>
    </section>
  );
}

function JobTile({ j }: { j: Row }) {
  const t = useTranslations("myJobs");
  const L = useLabels();
  const p = j.positions?.[0];
  return (
    <Link href={`/hire/jobs/${j.id}`} className="block h-full">
      <Card className="lift flex h-full flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-bold leading-snug">{j.title}</h2>
          <Badge tone={TONE[j.status] ?? "neutral"}>{L.status(j.status)}</Badge>
        </div>
        <p className="text-sm text-muted">{L.status(j.demand_type)} · {j.locality_name}</p>
        {p ? (
          <p className="mt-auto flex flex-wrap justify-between gap-2 num">
            <span>{p.trade_label} · {t("hiredCount", { filled: p.filled_count, openings: p.openings })}</span>
            <b>{L.pay(p.pay_paise, p.pay_unit)}</b>
          </p>
        ) : null}
      </Card>
    </Link>
  );
}

/** Finished work that waits for the hirer's "yes, it is done". */
function ToConfirm() {
  const t = useTranslations("myJobs");
  const q = useQuery({ queryKey: ["assignments"], queryFn: api.assignments, refetchInterval: 30_000 });
  const waiting = (q.data?.items ?? []).filter((a) => a.my_role === "DEMAND" && a.status === "COMPLETION_PENDING");
  return waiting.map((a) => (
    <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-fg bg-accent text-accent-fg shadow-hard">
      <p className="font-bold">{t("toConfirm", { name: a.worker_name ?? "", title: a.title })}</p>
      <Link href={`/hire/assignments/${a.id}`} className={buttonStyles("secondary")}>{t("check")}</Link>
    </Card>
  ));
}
