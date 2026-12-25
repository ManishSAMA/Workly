"use client";
/** Hires where the caller is the worker (`role="WORKER"`) or the hirer (`role="DEMAND"`): running ones first. Endpoint: GET /assignments */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const LIVE = ["CONFIRMED", "IN_PROGRESS", "COMPLETION_PENDING"];
const isLive = (a: Row) => LIVE.includes(a.status);

export function AssignmentsList({ role }: { role: "WORKER" | "DEMAND" }) {
  const t = useTranslations("assignments");
  const tr = useTranslations("reviews");
  const L = useLabels();
  const side = role === "WORKER" ? "worker" : "hire";
  const [tab, setTab] = useState<"live" | "past">("live");
  const list = useQuery({ queryKey: ["assignments"], queryFn: api.assignments, refetchInterval: 30_000 });
  return (
    <section className="space-y-6">
      <ScreenHeader title={role === "WORKER" ? t("workerTitle") : t("hireTitle")} description={t("description")}
        action={<Link href={`/${side}/reviews`} className={buttonStyles("secondary")}>{tr("title")}</Link>} />
      <QueryState query={list}>
        {(d) => {
          const mine = d.items.filter((a) => a.my_role === role);
          if (mine.length === 0) {
            return (
              <EmptyState icon="briefcase" title={t("emptyTitle")} body={role === "WORKER" ? t("emptyWorker") : t("emptyHire")}
                action={<Link href={role === "WORKER" ? "/worker/jobs" : "/hire/workers"} className={buttonStyles("primary")}>{role === "WORKER" ? t("findWork") : t("findWorkers")}</Link>} />
            );
          }
          const shown = mine.filter((a) => isLive(a) === (tab === "live"));
          return (
            <div className="space-y-4">
              <Tabs label={t("description")} value={tab} onChange={setTab} options={[
                { key: "live", label: t("live"), count: mine.filter(isLive).length },
                { key: "past", label: t("past"), count: mine.filter((a) => !isLive(a)).length },
              ]} />
              {shown.length === 0 ? <EmptyState icon="briefcase" title={t(`${tab}Empty`)} /> : null}
              <StaggerList items={shown} getKey={(a) => a.id} className="grid gap-3 md:grid-cols-2" renderItem={(a) => (
                <Link href={`/${side}/assignments/${a.id}`} className="block h-full">
                  <Card className="lift flex h-full flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg font-bold leading-snug">{a.title}</h2>
                      <Badge tone={a.status === "COMPLETED" ? "success" : a.status === "CANCELLED" ? "danger" : a.status === "COMPLETION_PENDING" ? "accent" : "brand"}>{L.status(a.status)}</Badge>
                    </div>
                    <p className="text-sm text-muted">{role === "WORKER" ? t("hirer", { name: a.hirer_name ?? "—" }) : t("workerName", { name: a.worker_name ?? "—" })} · {a.locality_name}</p>
                    <p className="mt-auto font-bold num">{L.pay(a.pay_paise, a.pay_unit)}</p>
                  </Card>
                </Link>
              )} />
            </div>
          );
        }}
      </QueryState>
    </section>
  );
}
