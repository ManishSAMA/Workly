"use client";
/**
 * The landing hero's live dispatch demo, in two client pieces that share one clock:
 *
 * - HeroMap: a real OpenStreetMap map of Sector 14, Gurugram, behind the hero. The hirer's pin,
 *   a dashed search ring and five nearby plumbers as distance tags. When the first plumber
 *   accepts, his tag turns marigold and the others are struck through.
 * - DispatchDemo: the instant-job card. Its countdown ticks and its bar drains while it asks;
 *   then it shows who accepted.
 *
 * Sample data only, tagged "Sample" (PRODUCT.md: invent no numbers). Reduced motion: the
 * final state, still.
 */
import { m } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { WorkerAvatar } from "@/components/domain/WorkerAvatar";
import { AreaMap, offsetPoint, type MapMarker } from "@/components/map";
import { spring } from "@/components/motion/tokens";
import { useReducedMotionSafe } from "@/components/motion/useReducedMotionSafe";

/** Sector 14, Gurugram (the seeded locality centroid). */
const HIRER = { lat: 28.472, lng: 77.043 };
// Sample plumbers: initials, distance and compass bearing from the hirer.
const WORKERS = [
  { id: "RK", km: 1.4, bearing: 62, winner: true },
  { id: "SY", km: 2.1, bearing: 250 },
  { id: "AV", km: 3.2, bearing: 128 },
  { id: "PV", km: 2.6, bearing: 330 },
  { id: "NS", km: 3.3, bearing: 196 },
];
const ACCEPT_AT_MS = 2800;
const START_LEFT_S = 9 * 60 + 12;

/** True once the sample plumber has accepted. Both pieces run the same timer from mount. */
function useAccepted() {
  const reduced = useReducedMotionSafe();
  const [accepted, setAccepted] = useState(reduced);
  useEffect(() => {
    if (reduced) return setAccepted(true);
    const timer = setTimeout(() => setAccepted(true), ACCEPT_AT_MS);
    return () => clearTimeout(timer);
  }, [reduced]);
  return accepted;
}

export function HeroMap() {
  const t = useTranslations("landing");
  const accepted = useAccepted();
  // Where the hirer's pin sits on screen: right of the hero card on desktop, under it on phones.
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => setWide(window.matchMedia("(min-width: 1024px)").matches), []);

  const markers = useMemo<MapMarker[]>(
    () => [
      ...WORKERS.map((w, i) => ({
        ...offsetPoint(HIRER, w.km, w.bearing),
        id: w.id,
        label: `${w.id} · ${w.km} km`,
        tone: accepted ? (w.winner ? ("accent" as const) : ("muted" as const)) : ("ink" as const),
        delayMs: accepted ? 0 : 300 + i * 140, // stagger only the first appearance
      })),
      { ...HIRER, id: "you", label: t("demoYou"), tone: "you" as const },
    ],
    [accepted, t],
  );

  if (wide === null) return <div className="absolute inset-0 bg-surface-2" aria-hidden="true" />;
  return (
    <div className="absolute inset-0" aria-hidden="true">
      <AreaMap
        center={HIRER}
        zoom={wide ? 13 : 12}
        markers={markers}
        radiusKm={2}
        interactive={false}
        focus={wide ? { x: 0.74, y: 0.5 } : { x: 0.5, y: 0.78 }}
      />
    </div>
  );
}

export function DispatchDemo() {
  const t = useTranslations("landing");
  const reduced = useReducedMotionSafe();
  const accepted = useAccepted();
  const [left, setLeft] = useState(START_LEFT_S);

  // The offer's clock runs while it waits for an answer, like the real worker card.
  useEffect(() => {
    if (accepted || reduced) return;
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [accepted, reduced]);
  const time = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;

  return (
    <div className="pointer-events-none relative h-[360px] lg:h-[520px]" aria-hidden="true">
      <m.div
        initial={reduced ? false : { opacity: 0, y: 24, rotate: -1.5 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ ...spring.bouncy, delay: reduced ? 0 : 0.15 }}
        className="pointer-events-auto absolute bottom-3 right-0 w-[19rem] overflow-hidden rounded-card border border-fg bg-surface shadow-hard-lg lg:bottom-auto lg:top-8"
      >
        <p className="flex justify-between border-b border-fg bg-accent px-3 py-2 font-mono text-xs font-bold uppercase text-accent-fg">
          <span>{t("demoJob")}</span>
          <span className="num">{t("demoLeft", { time })}</span>
        </p>
        {/* the offer window draining; it stops when someone accepts */}
        <div className="h-1.5 bg-surface-2">
          <m.div
            className="h-full bg-accent"
            initial={{ width: "100%" }}
            animate={{ width: accepted ? "100%" : "82%" }}
            transition={{ duration: accepted ? 0.3 : ACCEPT_AT_MS / 1000, ease: "linear" }}
          />
        </div>
        <div className="flex gap-3 p-3">
          {accepted ? (
            <m.span initial={reduced ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring.bouncy}>
              <WorkerAvatar name="Rakesh Kumar" className="h-14 w-14 shrink-0 text-base" />
            </m.span>
          ) : null}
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
      </m.div>
    </div>
  );
}
