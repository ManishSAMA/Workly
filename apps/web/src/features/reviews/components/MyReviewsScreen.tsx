"use client";
/**
 * Reviews (/worker/reviews and /hire/reviews): the ones still to write first, then received and
 * given. A received review can be answered once, in public.
 * Endpoints: GET /me/reviews, POST /reviews/{id}/response
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { Tabs } from "@/components/ui/Tabs";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { SafetyActions } from "@/features/safety";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";
import { ReviewCard } from "./ReviewCard";

export function MyReviewsScreen({ side }: { side: "worker" | "hire" }) {
  const t = useTranslations("reviews");
  const L = useLabels();
  const [tab, setTab] = useState<"received" | "given">("received");
  const q = useQuery({ queryKey: ["my-reviews"], queryFn: api.myReviews });
  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <QueryState query={q}>
        {(d) => (
          <>
            {d.to_write.map((x) => (
              <Card key={x.assignment_id} className="flex flex-wrap items-center justify-between gap-3 border-fg shadow-hard">
                <div>
                  <p className="font-bold">{t("rate", { name: x.other_name ?? "" })}</p>
                  <p className="text-sm text-muted">{x.title} · {t("until", { date: L.dateTime(x.window_closes_at) })}</p>
                </div>
                <Link href={`/${side}/assignments/${x.assignment_id}`} className={buttonStyles("primary")}>{t("write")}</Link>
              </Card>
            ))}
            <Tabs label={t("title")} value={tab} onChange={setTab} options={[
              { key: "received", label: t("received"), count: d.received.length },
              { key: "given", label: t("given"), count: d.given.length },
            ]} />
            {d[tab].length === 0 ? <EmptyState icon="star" title={t(`${tab}Empty`)} body={t(`${tab}EmptyBody`)} /> : (
              <ul className="space-y-3">
                {d[tab].map((r) => (
                  <li key={r.id}>
                    <ReviewCard r={r} name={r.other_name ?? ""}>{tab === "received" ? <Answer r={r} /> : null}</ReviewCard>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}

/** Under a received review: write the one public answer, or report the review. */
function Answer({ r }: { r: Row }) {
  const t = useTranslations("reviews");
  const tc = useTranslations("common2");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => api.respondReview(r.id, body.trim()),
    onSuccess: () => { toast(t("answerSent")); void qc.invalidateQueries({ queryKey: ["my-reviews"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  if (open && !r.response) {
    return (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <Textarea label={t("yourAnswer")} hint={t("answerHint")} rows={3} maxLength={300} value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex gap-2">
          <Button type="submit" disabled={!body.trim() || send.isPending}>{t("sendAnswer")}</Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {r.response ? null : <Button variant="secondary" onClick={() => setOpen(true)}>{t("reply")}</Button>}
      <SafetyActions target={{ type: "REVIEW", id: r.id }} />
    </div>
  );
}
