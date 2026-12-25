"use client";
/**
 * DayBars: one number per day as thin ink bars on one axis from zero, with the total as headline.
 * One measure per chart, so it needs no legend and no colour code. Pointing at (or arrowing to) a
 * day shows its date and value; the screen that uses it also has the numbers as a table.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import type { Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const W = 320;
const H = 96;

export function DayBars({ title, days, field }: { title: string; days: Row[]; field: string }) {
  const t = useTranslations("admin.analytics");
  const L = useLabels();
  const [at, setAt] = useState<number | null>(null);
  const values = days.map((d) => Number(d[field] ?? 0));
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const slot = W / Math.max(1, days.length);
  const bar = Math.min(14, Math.max(1, slot - 2)); // a 2 px gap between days
  const day = (iso: string) => new Intl.DateTimeFormat(L.locale === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso));
  const shown = at === null ? null : days[at];
  const move = (to: number) => setAt(Math.max(0, Math.min(days.length - 1, to)));
  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-bold">{title}</h2>
        <p className="text-sm text-muted num" aria-live="polite">{shown ? <><b className="text-fg">{values[at!]}</b> · {day(shown.day)}</> : t("peak", { n: Math.max(0, ...values) })}</p>
      </div>
      <p className="text-3xl font-extrabold num">{total}</p>
      <svg
        viewBox={`0 0 ${W} ${H + 1}`}
        preserveAspectRatio="none"
        className="h-24 w-full overflow-visible rounded-[3px]"
        role="img"
        tabIndex={0}
        aria-label={t("chartLabel", { title, total, days: days.length })}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          move(Math.floor(((e.clientX - box.left) / box.width) * days.length));
        }}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move((at ?? days.length) - 1);
          else if (e.key === "ArrowRight") move((at ?? -1) + 1);
        }}
      >
        {values.map((v, i) => {
          const h = v === 0 ? 0 : Math.max(2, (v / max) * H);
          return <rect key={days[i]!.day} x={i * slot + (slot - bar) / 2} y={H - h} width={bar} height={h} rx={1.5} className={at === null || at === i ? "fill-fg" : "fill-fg/30"} />;
        })}
        <line x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} className="stroke-border" strokeWidth={1} />
      </svg>
      <p className="flex justify-between text-xs text-muted num"><span>{days[0] ? day(days[0].day) : ""}</span><span>{days.length ? day(days.at(-1)!.day) : ""}</span></p>
    </Card>
  );
}
