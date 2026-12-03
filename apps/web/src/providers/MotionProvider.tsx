"use client";
/**
 * Wraps the app in <MotionConfig reducedMotion="user"> so every Motion animation honours the
 * operating system's "reduce motion" setting automatically (SAD §12.10).
 */
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
