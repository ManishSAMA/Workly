"use client";
/**
 * Lifts its children a few pixels, once, when they scroll into view. Content stays visible
 * from the first paint (no opacity 0), so slow phones never show a blank screen before
 * hydration. Reduced motion: no movement (SAD §12.10).
 */
import { m } from "motion/react";
import type { ReactNode } from "react";
import { distance, duration, ease } from "./tokens";
import { useReducedMotionSafe } from "./useReducedMotionSafe";

type FadeInProps = {
  children: ReactNode;
  /** Seconds to wait before starting. */
  delay?: number;
  className?: string;
};

export function FadeIn({ children, delay = 0, className }: FadeInProps) {
  const reduced = useReducedMotionSafe();
  return (
    <m.div
      className={className}
      initial={{ y: reduced ? 0 : distance.cardRise }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: duration.slow, ease: ease.standard, delay }}
    >
      {children}
    </m.div>
  );
}
