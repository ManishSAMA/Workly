"use client";
/**
 * Admin users (/admin/users): search by name or phone, filter by status, open a user.
 * Phone numbers show in full here: admins need them for support (every view is role-checked).
 * Endpoint: GET /admin/users?q=&status=
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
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

export function AdminUsersScreen() {
  const t = useTranslations("admin.users");
  const L = useLabels();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const list = useQuery({ queryKey: ["admin-users", search, status], queryFn: () => adminApi.users(search, status) });
  const items = list.data?.items ?? [];

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <form
        role="search"
        className="grid gap-3 sm:grid-cols-[1fr_12rem]"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <Input label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setSearch(q.trim())} placeholder={t("searchPlaceholder")} type="search" />
        <Select
          label={t("status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: "", label: t("statusAll") }, ...["ACTIVE", "SUSPENDED", "DEACTIVATED"].map((s) => ({ value: s, label: L.status(s) }))]}
        />
      </form>
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && items.length === 0 ? <EmptyState icon="user" title={t("empty")} /> : null}
      <StaggerList
        items={items}
        getKey={(u) => u.id}
        className="space-y-2"
        renderItem={(u) => (
          <Link href={`/admin/users/${u.id}`} className="block">
            <Card className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 transition-colors duration-200 hover:border-brand/40 hover:bg-surface-2">
              <div className="min-w-0">
                <p className="font-semibold">{u.display_name ?? t("noName")}</p>
                <p className="text-sm text-muted tabular-nums">{u.phone_e164} · {t("joined")} {L.dateTime(u.created_at)}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(u.capabilities ?? []).map((c: string) => <Badge key={c} tone="brand">{L.status(c)}</Badge>)}
                {u.is_admin ? <Badge tone="warning">{t("adminBadge")}</Badge> : null}
                {u.is_demo ? <Badge>{t("demo")}</Badge> : null}
                <Badge tone={u.status === "ACTIVE" ? "success" : "danger"}>{L.status(u.status)}</Badge>
              </div>
            </Card>
          </Link>
        )}
      />
    </section>
  );
}
