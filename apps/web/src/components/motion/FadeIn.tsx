"use client";
/**
 * Fades its children in and lifts them a few pixels, once, when they scroll into view.
 * Reduced motion: fade only, no movement (SAD §12.10).
 */
import { motion } from "motion/react";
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
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduced ? 0 : distance.cardRise }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: duration.slow, ease: ease.standard, delay }}
    >
      {children}
    </motion.div>
  );
}
