"use client";
/** People the caller blocked (/settings/blocked-users), with Unblock. Endpoints: GET /blocks, DELETE /blocks/{id} */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

export function BlockedUsersScreen() {
  const t = useTranslations("safety");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["blocks"], queryFn: api.blocks });
  const unblock = useMutation({
    mutationFn: (p: Row) => api.unblock(p.user_id),
    onSuccess: (_, p) => { toast(t("unblocked", { name: p.display_name ?? "" })); void qc.invalidateQueries({ queryKey: ["blocks"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("blockedTitle")} description={t("blockBody")} />
      <QueryState query={list}>
        {({ items }) => items.length === 0 ? <EmptyState icon="ban" title={t("blockedEmpty")} body={t("blockedEmptyBody")} /> : (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {items.map((p) => (
              <li key={p.user_id} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-bold">{p.display_name}</span>
                  <span className="block text-sm text-muted">{t("since", { when: L.ago(p.created_at) })}</span>
                </span>
                <Button variant="secondary" disabled={unblock.isPending} onClick={() => unblock.mutate(p)}>{t("unblock")}</Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </section>
  );
}
