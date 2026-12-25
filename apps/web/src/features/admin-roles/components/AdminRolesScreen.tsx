"use client";
/**
 * Admin roles (/admin/roles, SUPER_ADMIN only): who holds which admin role; give a role by
 * user ID (copy it from the user's page URL) or remove one. Both need a reason and are audited.
 * Endpoints: GET /admin/roles, POST /admin/roles, POST /admin/roles/{id}/revoke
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
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { adminApi } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

const ROLES = ["SUPPORT", "MODERATOR", "VERIFICATION_REVIEWER", "ANALYST", "TECH_ADMIN", "SUPER_ADMIN"] as const;

export function AdminRolesScreen() {
  const t = useTranslations("admin.roles");
  const L = useLabels();
  const qc = useQueryClient();
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<string>("SUPPORT");
  const [note, setNote] = useState("");
  const list = useQuery({ queryKey: ["admin-roles"], queryFn: adminApi.roles });
  const done = (text: string) => () => {
    setNote(text);
    qc.invalidateQueries({ queryKey: ["admin-roles"] });
  };
  const onError = (e: unknown) => setNote(L.error(e));
  const grant = useMutation({ mutationFn: (reason: string) => adminApi.grantRole(userId.trim(), role, reason), onSuccess: done(t("granted")), onError });
  const revoke = useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.revokeRole(id, reason), onSuccess: done(t("revoked")), onError });
  const items = list.data?.items ?? [];

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <Card className="space-y-3">
        <h2 className="font-semibold">{t("grant")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t("userId")} value={userId} onChange={(e) => setUserId(e.target.value)} className="font-mono text-sm" />
          <Select label={t("role")} value={role} onChange={(e) => setRole(e.target.value)} options={ROLES.map((r) => ({ value: r, label: t(`names.${r}`) }))} />
        </div>
        {userId.trim().length >= 32 ? <ReasonAction label={t("grant")} pending={grant.isPending} onConfirm={(reason) => grant.mutate(reason)} /> : null}
      </Card>
      {note ? <p role="status" className="text-sm font-medium">{note}</p> : null}
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && items.length === 0 ? <EmptyState icon="user" title={t("empty")} /> : null}
      <StaggerList
        items={items}
        getKey={(g) => g.id}
        className="space-y-2"
        renderItem={(g) => (
          <Card className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <Link href={`/admin/users/${g.user_id}`} className="font-bold underline decoration-2 underline-offset-4">{g.display_name ?? g.user_id}</Link>
              <p className="text-xs text-muted">{L.dateTime(g.created_at)}{g.reason ? ` · ${g.reason}` : ""}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warning">{t(`names.${g.role}`)}</Badge>
              <ReasonAction label={t("revoke")} variant="ghost" pending={revoke.isPending} onConfirm={(reason) => revoke.mutate({ id: g.id, reason })} />
            </div>
          </Card>
        )}
      />
    </section>
  );
}
