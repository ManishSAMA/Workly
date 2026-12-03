"use client";
/**
 * Motion in lightweight mode (SAD §12.10): components use the small `m` element and
 * LazyMotion loads the animation features in a separate chunk after first paint; `strict`
 * makes a stray full `motion.*` import fail loudly instead of bloating the bundle.
 * MotionConfig reducedMotion="user" honours the operating system's "reduce motion" setting.
 */
import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

const loadFeatures = () => import("./motion-features").then((mod) => mod.default);

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
