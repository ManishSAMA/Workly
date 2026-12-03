"use client";
/**
 * A check mark that draws itself inside a circle (confirmed hire, review submitted), 450 ms.
 * Reduced motion: a static check.
 */
import { motion } from "motion/react";
import { ease } from "./tokens";
import { useReducedMotionSafe } from "./useReducedMotionSafe";

export function CheckmarkDraw({ size = 56, label = "Done" }: { size?: number; label?: string }) {
  const reduced = useReducedMotionSafe();
  const draw = reduced ? { pathLength: 1 } : { pathLength: [0, 1] };
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" role="img" aria-label={label}>
      <circle cx="26" cy="26" r="24" className="fill-success/10 stroke-success" strokeWidth="2" />
      <motion.path
        d="M15 27 l7 7 l15 -15"
        fill="none"
        className="stroke-success"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: reduced ? 1 : 0 }}
        animate={draw}
        transition={{ duration: 0.45, ease: ease.emphasized }}
      />
    </svg>
  );
}
