"use client";
/** Admin jobs (/admin/jobs): the newest 200 jobs with status and fill. Endpoint: GET /admin/jobs?status= */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { ErrorState } from "@/components/ui/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { adminApi } from "@/lib/api/marketplace";
import { Link } from "@/i18n/navigation";
import { useLabels } from "@/lib/i18n/useLabels";

const STATUSES = ["OPEN", "PARTIALLY_FILLED", "FILLED", "COMPLETED", "CANCELLED"];

export function AdminJobsScreen() {
  const t = useTranslations("admin.jobs");
  const tu = useTranslations("admin.users");
  const L = useLabels();
  const [status, setStatus] = useState("");
  const list = useQuery({ queryKey: ["admin-jobs", status], queryFn: () => adminApi.jobs(status) });
  const items = list.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader
        title={t("title")}
        description={t("description")}
        action={
          <div className="w-48">
            <Select label={tu("status")} value={status} onChange={(e) => setStatus(e.target.value)}
              options={[{ value: "", label: tu("statusAll") }, ...STATUSES.map((s) => ({ value: s, label: L.status(s) }))]} />
          </div>
        }
      />
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && items.length === 0 ? <EmptyState icon="briefcase" title={t("empty")} /> : null}
      <StaggerList
        items={items}
        getKey={(j) => j.id}
        className="grid gap-2 md:grid-cols-2"
        renderItem={(j) => (
          <Link href={`/admin/jobs/${j.id}`} className="block h-full"><Card className="lift flex h-full flex-col gap-1 py-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{j.title}</p>
              <Badge tone={["CANCELLED", "SUSPENDED"].includes(j.status) ? "danger" : j.status === "OPEN" ? "brand" : "success"}>{L.status(j.status)}</Badge>
            </div>
            <p className="text-sm text-muted">
              {L.status(j.demand_type)} · {j.locality_name} · {t("owner")}: {j.owner_name ?? "—"}
            </p>
            <p className="text-sm tabular-nums">
              {t("filled")}: {j.filled ?? 0}/{j.openings ?? 0} · {t("created")} {L.dateTime(j.created_at)}
            </p>
          </Card></Link>
        )}
      />
    </section>
  );
}
