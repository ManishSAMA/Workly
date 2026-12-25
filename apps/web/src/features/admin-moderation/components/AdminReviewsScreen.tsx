"use client";
/**
 * Review moderation (/admin/reviews): take a review down, or put it back. Both rebuild the rating.
 * Endpoints: GET /admin/reviews?status=&max_score=, POST /admin/reviews/{id}/moderate
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ReasonAction } from "@/components/domain/ReasonAction";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { ReviewCard } from "@/features/reviews";
import { adminApi, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function AdminReviewsScreen() {
  const t = useTranslations("admin.reviews");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState("PUBLISHED");
  const [max, setMax] = useState("");
  const list = useQuery({ queryKey: ["admin-reviews", status, max], queryFn: () => adminApi.reviews(status, max) });
  const act = useMutation({
    mutationFn: ({ r, reason }: { r: Row; reason: string }) => adminApi.moderateReview(r.id, status === "REMOVED", reason),
    onSuccess: () => { toast(status === "REMOVED" ? t("restored") : t("removed")); void qc.invalidateQueries({ queryKey: ["admin-reviews"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <div className="grid max-w-xl grid-cols-2 gap-3">
        <Select label={t("show")} value={status} onChange={(e) => setStatus(e.target.value)} options={["PUBLISHED", "REMOVED"].map((s) => ({ value: s, label: t(s) }))} />
        <Select label={t("score")} value={max} onChange={(e) => setMax(e.target.value)} options={[{ value: "", label: t("any") }, ...["1", "2", "3"].map((n) => ({ value: n, label: t("upTo", { n }) }))]} />
      </div>
      <QueryState query={list}>
        {({ items }) => items.length === 0 ? <EmptyState icon="star" title={t("empty")} /> : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {items.map((r) => (
              <li key={r.id}>
                <ReviewCard r={r} name={r.reviewer_name ?? "—"}>
                  <p className="text-sm text-muted">{t("about")} <Link href={`/admin/users/${r.subject_id}`} className="font-bold text-fg underline">{r.subject_name ?? "—"}</Link></p>
                  <ReasonAction label={status === "REMOVED" ? t("restore") : t("remove")} variant={status === "REMOVED" ? "secondary" : "danger"} pending={act.isPending} onConfirm={(reason) => act.mutate({ r, reason })} />
                </ReviewCard>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </section>
  );
}
