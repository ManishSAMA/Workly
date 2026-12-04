"use client";
/**
 * The landing hero's live dispatch demo, laid on the Sector map: the hirer's pin, five nearby
 * plumbers as distance tags, and an instant-job card. The offer goes out, one plumber accepts
 * first (his tag turns marigold), the others close. It plays once, then rests on the result.
 * Sample data only, and tagged "Sample" (PRODUCT.md: invent no numbers).
 * Reduced motion: the final state, still.
 */
import { m } from "motion/react";
import { useTranslations } from "next-intl";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { useEffect, useState } from "react";
import { spring } from "@/components/motion/tokens";
import { useReducedMotionSafe } from "@/components/motion/useReducedMotionSafe";
import { cn } from "@/lib/utils";

// Positions are % of the stage; km is the label each tag shows.
const WORKERS = [
  // Kept out of the job card: it sits top-right on desktop and along the bottom on phones.
  { id: "RK", km: 1.4, x: 70, y: 46, winner: true },
  { id: "SY", km: 2.1, x: 12, y: 42 },
  { id: "AV", km: 3.2, x: 70, y: 60 },
  { id: "PV", km: 2.6, x: 22, y: 12 },
  { id: "NS", km: 3.3, x: 6, y: 22 },
];
const PLACES = [
  { name: "Sector 14", x: 30, y: 70 },
  { name: "Sector 15", x: 4, y: 56 },
  { name: "DLF Phase 2", x: 4, y: 4 },
];
const ACCEPT_AT_MS = 2400;

export function DispatchDemo() {
  const t = useTranslations("landing");
  const reduced = useReducedMotionSafe();
  const [accepted, setAccepted] = useState(reduced);

  useEffect(() => {
    if (reduced) return setAccepted(true);
    const timer = setTimeout(() => setAccepted(true), ACCEPT_AT_MS);
    return () => clearTimeout(timer);
  }, [reduced]);

  return (
    <div className="relative h-[360px] lg:h-[520px]" aria-hidden="true">
      {/* the hirer, with the search radius */}
      <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-fg lg:h-56 lg:w-56" />
      <div className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-accent bg-fg" />
      <span className="spec absolute left-1/2 top-1/2 mt-5 -translate-x-1/2 bg-fg text-bg">{t("demoYou")}</span>

      {WORKERS.map((w) => (
        <m.span
          key={w.id}
          initial={reduced ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...spring.bouncy, delay: reduced ? 0 : 0.3 + WORKERS.indexOf(w) * 0.12 }}
          className={cn(
            "spec absolute num",
            accepted && w.winner ? "bg-accent text-accent-fg" : "bg-surface text-fg",
            accepted && !w.winner && "text-muted line-through",
          )}
          style={{ left: `${w.x}%`, top: `${w.y}%` }}
        >
          {w.id} · {w.km} km
        </m.span>
      ))}

      {/* Place names make the grid read as "your sector", not any map. Illustrative only. */}
      {PLACES.map((p) => (
        <span key={p.name} className="absolute font-mono text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-muted" style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-hidden="true">
          {p.name}
        </span>
      ))}

      {/* the instant job card */}
      <div className="absolute bottom-3 right-0 w-[19rem] overflow-hidden rounded-card border border-fg bg-surface shadow-hard-lg lg:bottom-auto lg:top-8">
        <p className="flex justify-between border-b border-fg bg-accent px-3 py-2 font-mono text-xs font-bold uppercase text-accent-fg">
          <span>{t("demoJob")}</span>
          <span className="num">{t("demoLeft", { time: "09:12" })}</span>
        </p>
        <div className="flex gap-3 p-3">
          {accepted ? <WorkerAvatar name="Rakesh Kumar" className="h-14 w-14 shrink-0 text-base" /> : null}
          <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">
            {accepted ? t("demoAccepted", { name: "Rakesh K." }) : t("demoAsking")}
          </p>
          <p className="text-sm text-muted">{accepted ? t("demoWho") : "Sector 14"}</p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            <span className="spec num">₹800/day</span>
            <span className="spec num">1.4 km</span>
            {accepted ? <span className="spec num">~6 min</span> : null}
            <span className="spec text-muted [border-color:currentColor]">{t("sampleNote")}</span>
          </p>
          </div>
        </div>
      </div>
    </div>
  );
}
