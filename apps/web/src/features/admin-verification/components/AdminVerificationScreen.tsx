"use client";
/**
 * Verification queue (/admin/verification): demo requests waiting for a decision. Approve or
 * reject, each with a reason; the user gets an in-app notification and the audit log a row.
 * An admin cannot decide their own request (CANNOT_DECIDE_OWN).
 * Endpoints: GET /admin/verification?status=PENDING, POST /admin/verification/{id}/decide
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ReasonAction } from "@/components/domain/ReasonAction";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { StaggerList } from "@/components/motion/StaggerList";
import { ErrorState } from "@/components/ui/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function AdminVerificationScreen() {
  const t = useTranslations("admin.verification");
  const tu = useTranslations("admin.users");
  const L = useLabels();
  const [status, setStatus] = useState("PENDING");
  const list = useQuery({ queryKey: ["admin-verification", status], queryFn: () => adminApi.verificationQueue(status) });
  const items = list.data?.items ?? [];
  return (
    <section className="space-y-6">
      <ScreenHeader
        title={t("title")}
        description={t("description")}
        action={
          <div className="w-44">
            <Select label={tu("status")} value={status} onChange={(e) => setStatus(e.target.value)}
              options={["PENDING", "VERIFIED", "REJECTED"].map((s) => ({ value: s, label: L.status(s) }))} />
          </div>
        }
      />
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && items.length === 0 ? <EmptyState icon="shield" title={t("empty")} /> : null}
      <StaggerList items={items} getKey={(r) => r.id} className="grid gap-3 lg:grid-cols-2" renderItem={(r) => <Request r={r} />} />
    </section>
  );
}

function Request({ r }: { r: Row }) {
  const t = useTranslations("admin.verification");
  const tv = useTranslations("verification");
  const tu = useTranslations("admin.users");
  const L = useLabels();
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: ({ decision, reason }: { decision: "VERIFIED" | "REJECTED"; reason: string }) => adminApi.decide(r.id, decision, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-verification"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });
  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{tv(r.kind)}</p>
          <Link href={`/admin/users/${r.subject_user_id}`} className="text-sm font-bold underline decoration-2 underline-offset-4">
            {r.display_name ?? r.subject_user_id}
          </Link>
        </div>
        <div className="flex gap-1.5">
          {r.is_mock ? <Badge>{tu("demo")}</Badge> : null}
          <Badge tone={r.status === "VERIFIED" ? "success" : r.status === "REJECTED" ? "danger" : "warning"}>{L.status(r.status)}</Badge>
        </div>
      </div>
      {r.note ? <p className="rounded-control bg-bg px-3 py-2 text-sm">{t("note", { note: r.note })}</p> : null}
      <p className="text-xs text-muted">{L.dateTime(r.decided_at ?? r.created_at)}</p>
      {r.status === "PENDING" ? (
        <div className="mt-auto flex flex-wrap gap-2">
          <ReasonAction label={t("approve")} pending={decide.isPending} onConfirm={(reason) => decide.mutate({ decision: "VERIFIED", reason })} />
          <ReasonAction label={t("reject")} variant="secondary" pending={decide.isPending} onConfirm={(reason) => decide.mutate({ decision: "REJECTED", reason })} />
        </div>
      ) : null}
      {decide.isError ? <p role="alert" className="text-sm text-danger">{L.error(decide.error)}</p> : null}
    </Card>
  );
}
