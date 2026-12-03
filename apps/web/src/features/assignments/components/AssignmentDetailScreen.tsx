"use client";
/**
 * One assignment, for its worker or its hirer. While live it shows the address and the other
 * party's phone (tap to call). The worker taps Start; either side taps Done; then both rate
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
import { formatPaise } from "@/lib/format/money";
import { api, errorText } from "@/lib/api/marketplace";
import { humanize } from "@/lib/utils";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";

export function AssignmentDetailScreen() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const a = useQuery({ queryKey: ["assignment", assignmentId], queryFn: () => api.assignment(assignmentId) });
  const done = () => qc.invalidateQueries({ queryKey: ["assignment", assignmentId] });
  const move = useMutation({
    mutationFn: (action: "start" | "complete" | "cancel") => api.moveAssignment(assignmentId, action),
    onSuccess: () => { setConfirmCancel(false); done(); },
    onError: (e) => setNote(errorText(e)),
  });
  const review = useMutation({
    mutationFn: () => api.review(assignmentId, stars, comment),
    onSuccess: () => { setNote("Thank you for your review."); done(); },
    onError: (e) => setNote(errorText(e)),
  });
  const x = a.data;
  if (a.isError) return <p role="alert" className="text-danger">{errorText(a.error)}</p>;
  if (!x) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-1/2" /><Skeleton className="h-32 w-full" /></div>;
  const live = ["CONFIRMED", "IN_PROGRESS"].includes(x.status);
  // Only the worker starts the work (the API answers 403 to the hirer).
  const canStart = x.status === "CONFIRMED" && x.my_role === "WORKER";
  const other = x.my_role === "WORKER" ? x.hirer_name : x.worker_name;

  return (
    <section className="space-y-6">
      <ScreenHeader title={x.title} description={`${x.my_role === "WORKER" ? "Hirer" : "Worker"}: ${other ?? "—"}`}
        action={<Badge tone={x.status === "COMPLETED" ? "success" : "brand"}>{humanize(x.status)}</Badge>} />
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}

      <FadeIn delay={0.04}>
        <Card className="space-y-2">
          <p>{x.locality_name}{x.address_line ? ` · ${x.address_line}` : ""}</p>
          <p className="font-semibold">{formatPaise(x.pay_paise)} / {String(x.pay_unit).toLowerCase()}</p>
          {x.contact_phone ? (
            <a href={`tel:${x.contact_phone}`} className="inline-flex min-h-touch items-center gap-2 rounded-pill bg-brand px-5 text-sm font-semibold text-brand-fg shadow-card transition-transform active:scale-[0.97]">Call {other} · {x.contact_phone}</a>
          ) : null}
        </Card>
      </FadeIn>

      {live ? (
        <div className="flex flex-wrap items-center gap-2">
          {canStart ? <Button onClick={() => move.mutate("start")} disabled={move.isPending}>Start work</Button> : null}
          <Button variant={canStart ? "secondary" : "primary"} onClick={() => move.mutate("complete")} disabled={move.isPending}>
            Mark as done
          </Button>
          {confirmCancel ? (
            <span className="flex items-center gap-2 text-sm">
              Cancel this work?
              <Button variant="danger" onClick={() => move.mutate("cancel")} disabled={move.isPending}>Yes, cancel</Button>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)}>No</Button>
            </span>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmCancel(true)}>Cancel</Button>
          )}
        </div>
      ) : null}

      {x.status === "COMPLETED" && x.review ? (
        <FadeIn>
          <Card className="space-y-3">
            {x.review.can_review ? (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (stars) review.mutate(); }}>
                <h2 className="font-semibold">Rate {other}</h2>
                <div className="flex gap-1" role="radiogroup" aria-label="Overall score">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} stars`}
                      onClick={() => setStars(n)}
                      className={`flex min-h-touch min-w-touch items-center justify-center transition-[transform,color] duration-150 active:scale-90 ${n <= stars ? "text-warning" : "text-border hover:text-warning/50"}`}>
                      <Icon name="star" className="h-8 w-8 fill-current" />
                    </button>
                  ))}
                </div>
                <Input label="Comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
                <Button type="submit" disabled={!stars || review.isPending}>Submit review</Button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <CheckmarkDraw />
                <p>You rated {other} {x.review.my_score}/5.</p>
              </div>
            )}
          </Card>
        </FadeIn>
      ) : null}
    </section>
  );
}
