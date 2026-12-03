"use client";
/**
 * The hero's stack of sample worker cards. Cards enter with a stagger, then float gently.
 * Sample data only (clearly illustrative; no real people). Reduced motion: static stack.
 */
import { motion } from "motion/react";
import { duration, ease, stagger } from "@/components/motion/tokens";
import { useReducedMotionSafe } from "@/components/motion/useReducedMotionSafe";
import { Icon } from "@/components/ui/Icon";

const SAMPLE = [
  { initials: "RK", trade: "Electrician", km: "1.2 km", rating: "4.8", score: 92 },
  { initials: "SM", trade: "Plumber", km: "2.5 km", rating: "4.6", score: 87 },
  { initials: "AJ", trade: "Carpenter", km: "3.1 km", rating: "4.9", score: 81 },
];

export function HeroCards() {
  const reduced = useReducedMotionSafe();
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden="true">
      {SAMPLE.map((w, i) => (
        <motion.div
          key={w.initials}
          className="mb-3 flex items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-lift"
          style={{ marginLeft: `${i * 1.25}rem` }}
          initial={{ opacity: 0, y: reduced ? 0 : 24 }}
          animate={reduced ? { opacity: 1, y: 0 } : { opacity: 1, y: [0, -6, 0] }}
          transition={
            reduced
              ? { duration: duration.base }
              : {
                  opacity: { duration: duration.slow, ease: ease.standard, delay: 0.2 + i * stagger.each * 3 },
                  y: { duration: 4, repeat: Infinity, ease: "easeInOut", delay: i * 0.6 },
                }
          }
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">
            {w.initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{w.trade}</p>
            <p className="flex items-center gap-1 text-sm text-muted">
              <Icon name="map" className="h-4 w-4" /> {w.km}
              <Icon name="star" className="ml-2 h-4 w-4 text-warning" /> {w.rating}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-brand">{w.score}</p>
            <p className="text-[10px] uppercase text-muted">match</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
