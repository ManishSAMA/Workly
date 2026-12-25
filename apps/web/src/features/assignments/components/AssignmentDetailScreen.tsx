"use client";
/**
 * One hire, for its worker or its hirer. It always shows where the work stands (four steps) and
 * the one thing this person has to do next:
 *   CONFIRMED           worker types the hirer's 6-digit start code; the hirer sees the code
 *   IN_PROGRESS         worker hands in a photo and a note and says they were paid; the hirer can
 *                       also close the work themselves
 *   COMPLETION_PENDING  the hirer looks at the photo and confirms
 *   COMPLETED           both rate each other
 * The address and phone number show only while the hire is live. Money never goes through Workly.
 * Endpoints: GET /assignments/{id}, POST /assignments/{id}/start|completion|complete|cancel,
 *            PUT /assignments/{id}/review
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { CheckmarkDraw } from "@/components/motion/CheckmarkDraw";
import { FadeIn } from "@/components/motion/FadeIn";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { PhotoField } from "@/components/ui/PhotoField";
import { QueryState } from "@/components/ui/QueryState";
import { StarInput } from "@/components/ui/Stars";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { SafetyActions } from "@/features/safety";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";

const STEPS = ["CONFIRMED", "IN_PROGRESS", "COMPLETION_PENDING", "COMPLETED"] as const;
const LIVE = ["CONFIRMED", "IN_PROGRESS", "COMPLETION_PENDING"];

export function AssignmentDetailScreen() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const q = useQuery({
    queryKey: ["assignment", assignmentId],
    queryFn: () => api.assignment(assignmentId),
    // The other person moves the work along too: keep up while it is live.
    refetchInterval: (s) => (LIVE.includes(s.state.data?.status) ? 10_000 : false),
  });
  return <QueryState query={q}>{(a) => <Detail a={a} />}</QueryState>;
}

/** Runs one step, then refreshes everything that shows this hire. */
function useStep<A = void>(fn: (arg: A) => Promise<unknown>, done?: string) {
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      if (done) toast(done);
      for (const k of ["assignment", "assignments", "my-reviews", "my-jobs", "job", "dispatch"]) void qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(L.error(e), "error"),
  });
}

function Detail({ a }: { a: Row }) {
  const t = useTranslations("assignments");
  const L = useLabels();
  const isWorker = a.my_role === "WORKER";
  const other: string = (isWorker ? a.hirer_name : a.worker_name) ?? "—";
  const cancel = useStep(() => api.moveAssignment(a.id, "cancel"), t("cancelled"));
  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={a.title} description={isWorker ? t("hirer", { name: other }) : t("workerName", { name: other })}
        action={<Badge tone={a.status === "COMPLETED" ? "success" : a.status === "CANCELLED" ? "danger" : "brand"}>{L.status(a.status)}</Badge>} />

      {a.status === "CANCELLED" ? null : <Progress status={a.status} />}
      <NextStep a={a} isWorker={isWorker} other={other} />
      <Facts a={a} isWorker={isWorker} other={other} />
      {a.review ? <Review a={a} other={other} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <SafetyActions target={{ type: "ASSIGNMENT", id: a.id }} person={{ id: isWorker ? a.demand_user_id : a.worker_user_id, name: other }} />
        {a.status === "CONFIRMED" || a.status === "IN_PROGRESS" ? (
          <ConfirmButton variant="ghost" className="text-danger" title={t("cancelAsk")} body={t("cancelBody", { name: other })} confirmLabel={t("cancelYes")} onConfirm={() => cancel.mutateAsync()}>{t("cancelWork")}</ConfirmButton>
        ) : null}
      </div>
    </section>
  );
}

/** The four steps as a ruler: done, now, still to come. */
function Progress({ status }: { status: string }) {
  const t = useTranslations("assignments");
  const at = STEPS.indexOf(status as (typeof STEPS)[number]);
  return (
    <ol className="grid grid-cols-4 gap-1.5">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className="space-y-1.5">
          <span aria-hidden="true" className={cn("block h-2.5 rounded-[3px] border border-fg transition-colors duration-300", i < at || status === "COMPLETED" ? "bg-success" : i === at ? "bg-accent" : "bg-surface")} />
          <span className={cn("block text-xs sm:text-sm", i === at ? "font-bold" : "text-muted")}>{t(`steps.${s}`)}</span>
        </li>
      ))}
    </ol>
  );
}

function NextStep({ a, isWorker, other }: { a: Row; isWorker: boolean; other: string }) {
  const t = useTranslations("assignments");
  const close = useStep(() => api.moveAssignment(a.id, "complete"), t("closed"));
  const confirm = useStep(() => api.confirmWork(a.id), t("closed"));
  if (a.status === "CONFIRMED") {
    return isWorker ? <StartForm id={a.id} /> : (
      <Card className="space-y-2 border-fg shadow-hard">
        <h2 className="font-bold">{t("codeTitle")}</h2>
        <p className="font-mono text-4xl font-bold tracking-[0.2em] num" aria-label={a.start_code?.split("").join(" ")}>{a.start_code}</p>
        <p className="text-muted">{t("codeBody", { name: other })}</p>
      </Card>
    );
  }
  if (a.status === "IN_PROGRESS") {
    return isWorker ? <HandInForm id={a.id} /> : (
      <Card className="space-y-3 border-fg shadow-hard">
        <h2 className="font-bold">{t("runningTitle")}</h2>
        <p className="text-muted text-pretty">{t("runningBody", { name: other })}</p>
        <ConfirmButton variant="secondary" title={t("closeAsk")} body={t("closeBody")} confirmLabel={t("closeYes")} onConfirm={() => close.mutateAsync()}>{t("closeWork")}</ConfirmButton>
      </Card>
    );
  }
  if (a.status === "COMPLETION_PENDING") {
    return isWorker ? (
      <Card className="flex items-start gap-3"><Icon name="clock" className="mt-0.5 h-5 w-5 shrink-0" /><p>{t("waitingConfirm", { name: other })}</p></Card>
    ) : (
      <Card className="space-y-4 border-fg shadow-hard">
        <h2 className="text-lg font-bold">{t("checkTitle", { name: other })}</h2>
        <Proof a={a} />
        <Button className="w-full sm:w-auto" disabled={confirm.isPending} onClick={() => confirm.mutate()}><Icon name="check" /> {t("confirmWork")}</Button>
        <p className="text-sm text-muted">{t("notRight")}</p>
      </Card>
    );
  }
  return a.status === "COMPLETED" && !isWorker && (a.after_photo_url || a.completion_note) ? <Card><Proof a={a} /></Card> : null;
}

/** The worker's photo of the finished work, and their note. */
function Proof({ a }: { a: Row }) {
  const t = useTranslations("assignments");
  return (
    <div className="space-y-3">
      {a.after_photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires
        <img src={a.after_photo_url} alt={t("proofPhoto")} className="max-h-96 w-full rounded-card border border-border object-contain" />
      ) : null}
      {a.completion_note ? <p className="border-l-2 border-border pl-3 text-pretty">{a.completion_note}</p> : null}
    </div>
  );
}

function StartForm({ id }: { id: string }) {
  const t = useTranslations("assignments");
  const [code, setCode] = useState("");
  const start = useStep(() => api.moveAssignment(id, "start", code), t("started"));
  return (
    <Card className="border-fg shadow-hard">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start.mutate(); }}>
        <Input label={t("startCode")} hint={t("startCodeHint")} value={code} inputMode="numeric" autoComplete="off" maxLength={6}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="font-mono text-2xl tracking-[0.3em] num" />
        <Button type="submit" className="w-full sm:w-auto" disabled={start.isPending || code.length !== 6}>{t("start")}</Button>
      </form>
    </Card>
  );
}

function HandInForm({ id }: { id: string }) {
  const t = useTranslations("assignments");
  const [photo, setPhoto] = useState("");
  const [note, setNote] = useState("");
  const [paid, setPaid] = useState(false);
  const send = useStep(() => api.submitWork(id, { after_photo_media_id: photo, completion_note: note.trim(), payment_received_confirmed: paid }), t("handedIn"));
  return (
    <Card className="border-fg shadow-hard">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <h2 className="text-lg font-bold">{t("handInTitle")}</h2>
        <PhotoField label={t("afterPhoto")} kind="JOB_PHOTO" onUploaded={setPhoto} />
        <Textarea label={t("whatDone")} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-control border border-border px-4 py-2">
          <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-5 w-5 shrink-0 accent-brand" />
          {t("wasPaid")}
        </label>
        <p className="text-sm text-muted">{t("notPaid")}</p>
        <Button type="submit" className="w-full sm:w-auto" disabled={!photo || !note.trim() || !paid || send.isPending}>{t("handIn")}</Button>
      </form>
    </Card>
  );
}

function Facts({ a, isWorker, other }: { a: Row; isWorker: boolean; other: string }) {
  const t = useTranslations("assignments");
  const tf = useTranslations("jobFacts");
  const L = useLabels();
  const live = LIVE.includes(a.status);
  return (
    <FadeIn delay={0.04}>
      <Card className="space-y-4">
        <ul className="space-y-2">
          <li className="flex gap-3"><Icon name="pin" className="mt-0.5 h-5 w-5 shrink-0" /> {[a.address_line, a.locality_name].filter(Boolean).join(", ")}</li>
          {a.start_at ? <li className="flex gap-3"><Icon name="calendar" className="mt-0.5 h-5 w-5 shrink-0" /> {tf("starts", { date: L.dateTime(a.start_at) })}</li> : null}
        </ul>
        <div>
          <p className="text-2xl font-extrabold num">{L.pay(a.pay_paise, a.pay_unit)}</p>
          {live ? <p className="text-sm text-muted">{isWorker ? t("payWorker") : t("payHirer", { name: other })}</p> : null}
        </div>
        {a.description ? <p className="whitespace-pre-line border-t border-dashed border-border pt-4 text-pretty">{a.description}</p> : null}
        {a.before_photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires
          <img src={a.before_photo_url} alt={t("beforePhoto")} className="max-h-72 rounded-card border border-border object-contain" />
        ) : null}
        {a.contact_phone || a.site_lat != null ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            {a.contact_phone ? <a href={`tel:${a.contact_phone}`} className={buttonStyles("primary")}><Icon name="phone" /> {t("call", { name: other, phone: a.contact_phone })}</a> : null}
            {a.site_lat != null ? (
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${a.site_lat},${a.site_lng}`} target="_blank" rel="noreferrer" className={buttonStyles("secondary")}><Icon name="route" /> {t("directions")}</a>
            ) : null}
          </div>
        ) : null}
      </Card>
    </FadeIn>
  );
}

function Review({ a, other }: { a: Row; other: string }) {
  const t = useTranslations("assignments");
  const L = useLabels();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const send = useStep(() => api.review(a.id, stars, comment.trim()), t("thanks"));
  if (!a.review.can_review) {
    return (
      <Card className="flex items-center gap-3">
        <CheckmarkDraw />
        <div><p className="font-bold">{t("youRated", { name: other, score: a.review.my_score })}</p>{a.review.my_comment ? <p className="text-muted">{a.review.my_comment}</p> : null}</div>
      </Card>
    );
  }
  if (Date.parse(a.review.window_closes_at) < Date.now()) return <p className="text-muted">{t("reviewClosed")}</p>;
  return (
    <Card className="border-fg shadow-hard">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (stars) send.mutate(); }}>
        <div><h2 className="text-lg font-bold">{t("rate", { name: other })}</h2><p className="text-sm text-muted">{t("reviewUntil", { date: L.dateTime(a.review.window_closes_at) })}</p></div>
        <StarInput label={t("overall")} value={stars} onChange={setStars} />
        <Textarea label={t("comment")} rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
        <Button type="submit" disabled={!stars || send.isPending}>{t("submitReview")}</Button>
      </form>
    </Card>
  );
}
