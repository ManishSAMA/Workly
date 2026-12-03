"use client";
/**
 * Page-enter animation for the marketplace shell: content fades in and rises 8 px.
 * Used from (marketplace)/template.tsx, which re-mounts on every navigation, so the
 * animation plays on each route change. Reduced motion: instant swap.
 */
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { distance, duration, ease } from "./tokens";
import { useReducedMotionSafe } from "./useReducedMotionSafe";

export function PageTransition({ children }: { children: ReactNode }) {
  const reduced = useReducedMotionSafe();
  if (reduced) return <>{children}</>;
  return (
    <motion.div
      initial={{ opacity: 0, y: distance.pageRise }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.standard }}
    >
      {children}
    </motion.div>
  );
}
