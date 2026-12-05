"use client";
/**
 * One assignment, for its worker or its hirer. While live it shows the address and the other
 * party's phone (tap to call). The hirer sees a 6-digit start code; the worker types it to Start;
 * either side taps Done; then both rate
 * each other with one overall score (1–5) and an optional comment.
 * Endpoints: GET /assignments/{id}, POST /assignments/{id}/start|complete|cancel,
 *            PUT /assignments/{id}/review
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { CheckmarkDraw } from "@/components/motion/CheckmarkDraw";
import { FadeIn } from "@/components/motion/FadeIn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { api } from "@/lib/api/marketplace";
import { useTranslations } from "next-intl";
import { useLabels } from "@/lib/i18n/useLabels";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";

export function AssignmentDetailScreen() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const qc = useQueryClient();
  const t = useTranslations("assignments");
  const tc = useTranslations("common2");
  const L = useLabels();
  const [note, setNote] = useState("");
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [startCode, setStartCode] = useState("");
  const a = useQuery({ queryKey: ["assignment", assignmentId], queryFn: () => api.assignment(assignmentId) });
  const done = () => qc.invalidateQueries({ queryKey: ["assignment", assignmentId] });
  const move = useMutation({
    mutationFn: (action: "start" | "complete" | "cancel") => api.moveAssignment(assignmentId, action, startCode),
    onSuccess: () => { setConfirmCancel(false); done(); },
    onError: (e) => setNote(L.error(e)),
  });
  const review = useMutation({
    mutationFn: () => api.review(assignmentId, stars, comment),
    onSuccess: () => { setNote(t("thanks")); done(); },
    onError: (e) => setNote(L.error(e)),
  });
  const x = a.data;
  if (a.isError) return <p role="alert" className="text-danger">{L.error(a.error)}</p>;
  if (!x) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-1/2" /><Skeleton className="h-32 w-full" /></div>;
  const live = ["CONFIRMED", "IN_PROGRESS"].includes(x.status);
  // Only the worker starts the work (the API answers 403 to the hirer).
  const canStart = x.status === "CONFIRMED" && x.my_role === "WORKER";
  const other = x.my_role === "WORKER" ? x.hirer_name : x.worker_name;

  return (
    <section className="space-y-6">
      <ScreenHeader title={x.title} description={x.my_role === "WORKER" ? t("hirer", { name: other ?? "—" }) : t("workerName", { name: other ?? "—" })}
        action={<Badge tone={x.status === "COMPLETED" ? "success" : "brand"}>{L.status(x.status)}</Badge>} />
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}

      <FadeIn delay={0.04}>
        <Card className="space-y-2">
          <p>{x.locality_name}{x.address_line ? ` · ${x.address_line}` : ""}</p>
          <p className="font-semibold">{L.pay(x.pay_paise, x.pay_unit)}</p>
          {x.contact_phone ? (
            <a href={`tel:${x.contact_phone}`} className="inline-flex min-h-touch items-center gap-2 rounded-control border border-fg bg-brand px-5 text-sm font-bold text-brand-fg shadow-hard active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">{t("call", { name: other ?? "", phone: x.contact_phone })}</a>
          ) : null}
          {x.start_code ? <p className="font-semibold">{t("yourStartCode", { code: x.start_code })}</p> : null}
        </Card>
      </FadeIn>

      {live ? (
        <div className="flex flex-wrap items-center gap-2">
          {canStart ? (
            <>
              <Input label={t("startCode")} value={startCode} inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} onChange={(e) => setStartCode(e.target.value.replace(/\D/g, ""))} />
              <Button onClick={() => move.mutate("start")} disabled={move.isPending || startCode.length !== 6}>{t("start")}</Button>
            </>
          ) : null}
          <Button variant={canStart ? "secondary" : "primary"} onClick={() => move.mutate("complete")} disabled={move.isPending}>
            {t("done")}
          </Button>
          {confirmCancel ? (
            <span className="flex items-center gap-2 text-sm">
              {t("cancelAsk")}
              <Button variant="danger" onClick={() => move.mutate("cancel")} disabled={move.isPending}>{tc("yesCancel")}</Button>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)}>{tc("no")}</Button>
            </span>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmCancel(true)}>{tc("cancel")}</Button>
          )}
        </div>
      ) : null}

      {x.status === "COMPLETED" && x.review ? (
        <FadeIn>
          <Card className="space-y-3">
            {x.review.can_review ? (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (stars) review.mutate(); }}>
                <h2 className="font-semibold">{t("rate", { name: other ?? "" })}</h2>
                <div className="flex gap-1" role="radiogroup" aria-label={t("overall")}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t("stars", { count: n })}
                      onClick={() => setStars(n)}
                      className={`flex min-h-touch min-w-touch items-center justify-center transition-[transform,color] duration-150 active:scale-90 ${n <= stars ? "text-warning" : "text-border hover:text-warning/50"}`}>
                      <Icon name="star" className="h-8 w-8 fill-current" />
                    </button>
                  ))}
                </div>
                <Input label={t("comment")} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
                <Button type="submit" disabled={!stars || review.isPending}>{t("submitReview")}</Button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <CheckmarkDraw />
                <p>{t("youRated", { name: other ?? "", score: x.review.my_score })}</p>
              </div>
            )}
          </Card>
        </FadeIn>
      ) : null}
    </section>
  );
}
