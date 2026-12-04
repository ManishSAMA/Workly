"use client";
/**
 * One user for admins (/admin/users/[userId]): status, roles, verification, activity counts and
 * the admin actions on this user. Suspend signs the user out everywhere; reinstate undoes it.
 * Both need a reason and write the audit log (ADM-010).
 * Endpoints: GET /admin/users/{id}, POST /admin/users/{id}/suspend|reinstate
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ReasonAction } from "@/components/domain/ReasonAction";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-2">
      <h2 className="text-sm font-semibold text-muted">{title}</h2>
      {children}
    </Card>
  );
}

export function AdminUserDetailScreen() {
  const { userId } = useParams<{ userId: string }>();
  const t = useTranslations("admin.user");
  const tr = useTranslations("admin.roles.names");
  const tv = useTranslations("verification");
  const L = useLabels();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-user", userId], queryFn: () => adminApi.user(userId) });
  const act = useMutation({
    mutationFn: ({ suspend, reason }: { suspend: boolean; reason: string }) => adminApi.setSuspended(userId, suspend, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-user", userId] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });
  const u = q.data;
  if (q.isError) return <p role="alert" className="text-danger">{L.error(q.error)}</p>;
  if (!u) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-1/2" /><Skeleton className="h-40" /></div>;
  const suspended = u.status === "SUSPENDED";

  return (
    <section className="space-y-6">
      <Link href="/admin/users" className="text-sm font-bold underline decoration-2 underline-offset-4">{t("back")}</Link>
      <ScreenHeader
        title={u.display_name ?? "—"}
        description={`${u.phone_e164} · ${L.dateTime(u.created_at)}`}
        action={<Badge tone={suspended ? "danger" : "success"}>{L.status(u.status)}</Badge>}
      />
      {u.status_reason ? <p className="text-sm text-muted">{t("statusReason", { reason: u.status_reason })}</p> : null}

      <FadeIn delay={0.04}>
        <Card className="space-y-3">
          <p className="text-sm text-muted">{t("suspendHint")}</p>
          <ReasonAction
            label={suspended ? t("reinstate") : t("suspend")}
            variant={suspended ? "primary" : "danger"}
            pending={act.isPending}
            onConfirm={(reason) => act.mutate({ suspend: !suspended, reason })}
          />
          {act.isSuccess ? <p role="status" className="text-sm text-success">{t("done")}</p> : null}
          {act.isError ? <p role="alert" className="text-sm text-danger">{L.error(act.error)}</p> : null}
        </Card>
      </FadeIn>

      <div className="grid gap-3 md:grid-cols-2">
        <Section title={t("capabilities")}>
          <div className="flex flex-wrap gap-1.5">
            {u.capabilities.map((c: string) => <Badge key={c} tone="brand">{L.status(c)}</Badge>)}
            {u.roles.map((r: string) => <Badge key={r} tone="warning">{tr(r)}</Badge>)}
          </div>
        </Section>
        <Section title={t("counts")}>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {(["jobs", "assignments", "reviews_received"] as const).map((k) => (
              <div key={k}>
                <dd className="text-xl font-bold tabular-nums">{u.counts?.[k] ?? 0}</dd>
                <dt className="text-xs text-muted">{t(k)}</dt>
              </div>
            ))}
          </dl>
        </Section>
        <Section title={t("verifications")}>
          {u.verifications.length === 0 ? <p className="text-sm text-muted">—</p> : null}
          <ul className="space-y-1 text-sm">
            {u.verifications.map((v: Row) => (
              <li key={v.kind} className="flex justify-between gap-2">
                <span>{tv(v.kind)}</span>
                <Badge tone={v.status === "VERIFIED" ? "success" : v.status === "PENDING" ? "warning" : "neutral"}>{L.status(v.status)}</Badge>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={t("audit")}>
          {u.audit.length === 0 ? <p className="text-sm text-muted">{t("noAudit")}</p> : null}
          <ul className="space-y-2 text-sm">
            {u.audit.map((a: Row, i: number) => (
              <li key={i}>
                <span className="font-mono text-xs">{a.action}</span> · <span className="text-muted">{L.dateTime(a.created_at)}</span>
                {a.reason ? <p className="text-muted">{a.reason}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </section>
  );
}
