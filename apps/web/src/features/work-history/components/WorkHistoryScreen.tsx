"use client";
/**
 * Past jobs in the worker's own words (/worker/work-history): add and remove. Shown on the
 * profile as "in their own words", because nobody checks them.
 * Endpoints: GET /worker/profile, POST /worker/work-history, DELETE /worker/work-history/{id}
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useWorkerProfile, WithWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { yearsOf } from "@/features/worker-search";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const EMPTY = { title: "", trade: "", employer: "", start: "", end: "", description: "" };

export function WorkHistoryScreen() {
  const t = useTranslations("workHistory");
  const tw = useTranslations("workerProfile");
  const tp = useTranslations("publicWorker");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const profile = useWorkerProfile();
  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades });
  const refresh = () => qc.invalidateQueries({ queryKey: ["worker-profile"] });
  const onError = (e: unknown) => toast(L.error(e), "error");
  const trade = f.trade || profile.data?.trades[0]?.trade_code || "";
  const add = useMutation({
    mutationFn: () => api.addWorkHistory({
      trade_code: trade, title: f.title.trim(), description: f.description.trim() || null, employer_label: f.employer.trim() || null,
      start_year: f.start ? Number(f.start) : null, end_year: f.end ? Number(f.end) : null,
    }),
    onSuccess: () => { toast(t("added")); setOpen(false); setF(EMPTY); void refresh(); },
    onError,
  });
  const remove = useMutation({ mutationFn: api.deleteWorkHistory, onSuccess: () => { toast(t("removed")); void refresh(); }, onError });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const yearsWrong = Boolean(f.start && f.end && Number(f.end) < Number(f.start));
  const addButton = <Button onClick={() => setOpen(true)}><Icon name="plus" /> {t("add")}</Button>;
  const thisYear = new Date().getFullYear();
  return (
    <section className="max-w-3xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} action={profile.data?.work_history.length ? addButton : null} />
      <WithWorkerProfile>
        {(p) => p.work_history.length === 0 ? <EmptyState icon="briefcase" title={t("empty")} body={t("emptyBody")} action={addButton} /> : (
          <ul className="space-y-3">
            {p.work_history.map((h: Row) => (
              <li key={h.id}>
                <Card className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-bold">{h.title}</h2>
                    <p className="text-sm text-muted">{[L.label(h), h.employer_label, yearsOf(h, tp("today"))].filter(Boolean).join(" · ")}</p>
                    {h.description ? <p className="mt-1 text-pretty">{h.description}</p> : null}
                  </div>
                  <ConfirmButton variant="ghost" aria-label={t("remove", { title: h.title })} className="px-3" title={t("removeTitle")} body={h.title} confirmLabel={t("removeYes")} onConfirm={() => remove.mutateAsync(h.id)}>
                    <Icon name="trash" />
                  </ConfirmButton>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </WithWorkerProfile>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("add")}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!yearsWrong) add.mutate(); }}>
          <Input label={t("what")} placeholder={t("whatPlaceholder")} value={f.title} onChange={set("title")} minLength={3} maxLength={100} required />
          <Select label={tw("trade")} value={trade} onChange={set("trade")} options={(trades.data?.items ?? []).map((x) => ({ value: x.code, label: L.label(x) }))} />
          <Input label={t("employer")} value={f.employer} onChange={set("employer")} maxLength={60} />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t("from")} type="number" inputMode="numeric" min={1970} max={thisYear} value={f.start} onChange={set("start")} />
            <Input label={t("to")} type="number" inputMode="numeric" min={1970} max={thisYear} value={f.end} onChange={set("end")} error={yearsWrong ? t("yearsWrong") : undefined} hint={t("toHint")} />
          </div>
          <Textarea label={t("details")} rows={3} maxLength={300} value={f.description} onChange={set("description")} />
          <Button type="submit" block disabled={add.isPending}>{t("save")}</Button>
        </form>
      </Dialog>
    </section>
  );
}
