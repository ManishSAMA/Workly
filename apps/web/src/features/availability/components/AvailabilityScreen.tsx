"use client";
/**
 * Availability (/worker/availability): on duty now and for how long, usual working days and
 * hours, and a short note for hirers.
 * Endpoints: GET /worker/profile, PUT /worker/availability
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { WithWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { badDays, DAYS, toSchedule, toWeek, type Day, type DayPlan } from "../schedule";

export function AvailabilityScreen() {
  const t = useTranslations("availability");
  return (
    <section className="max-w-2xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <WithWorkerProfile>{(p) => <><OnDuty p={p} /><WeekForm p={p} /></>}</WithWorkerProfile>
    </section>
  );
}

/** The switch works at once; the hours only matter for the next time it is turned on. */
function OnDuty({ p }: { p: Row }) {
  const t = useTranslations("availability");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [hours, setHours] = useState("4");
  const duty = useMutation({
    mutationFn: (v: { on: boolean; hours: string }) => api.setAvailability(v.on, { hours: Number(v.hours) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["worker-profile"] }),
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <Card className="space-y-4 p-0 pb-4">
      <Switch label={p.available_now ? t("on") : t("off")} hint={p.available_now ? t("until", { time: L.dateTime(p.available_now_until) }) : t("offHint")} checked={p.available_now} disabled={duty.isPending} onChange={(on) => duty.mutate({ on, hours })} />
      <div className="px-4">
        <Select label={t("howLong")} value={hours} onChange={(e) => { setHours(e.target.value); if (p.available_now) duty.mutate({ on: true, hours: e.target.value }); }}
          options={["2", "4", "8", "12"].map((n) => ({ value: n, label: t("hours", { n }) }))} />
      </div>
    </Card>
  );
}

function WeekForm({ p }: { p: Row }) {
  const t = useTranslations("availability");
  const tc = useTranslations("common2");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [week, setWeek] = useState(() => toWeek(p.weekly_schedule));
  const [note, setNote] = useState<string>(p.status_note ?? "");
  const wrong = badDays(week);
  const setDay = (d: Day, change: Partial<DayPlan>) => setWeek((w) => ({ ...w, [d]: { ...w[d], ...change } }));
  const save = useMutation({
    // The API takes the switch with every call: send the hours that are left, so saving never extends or ends them.
    mutationFn: () => {
      const left = p.available_now_until ? Math.ceil((Date.parse(p.available_now_until) - Date.now()) / 3_600_000) : 0;
      return api.setAvailability(left > 0, { ...(left > 0 ? { hours: Math.min(12, left) } : {}), weekly_schedule: toSchedule(week), status_note: note.trim() || null });
    },
    onSuccess: () => { toast(tc("saved")); void qc.invalidateQueries({ queryKey: ["worker-profile"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!wrong.length) save.mutate(); }}>
      <h2 className="display text-2xl">{t("week")}</h2>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {DAYS.map((d) => (
          <li key={d}>
            <Switch label={t(`days.${d}`)} checked={week[d].on} onChange={(on) => setDay(d, { on })} />
            {week[d].on ? (
              <div className="grid grid-cols-2 gap-3 px-4 pb-4">
                <Input label={t("from")} type="time" required value={week[d].from} onChange={(e) => setDay(d, { from: e.target.value })} />
                <Input label={t("to")} type="time" required value={week[d].to} onChange={(e) => setDay(d, { to: e.target.value })} error={wrong.includes(d) ? t("wrong") : undefined} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Input label={t("note")} hint={t("noteHint")} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" className="w-full sm:w-auto" disabled={save.isPending || wrong.length > 0}>{save.isPending ? tc("saving") : tc("save")}</Button>
    </form>
  );
}
