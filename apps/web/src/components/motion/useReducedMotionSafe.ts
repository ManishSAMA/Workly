"use client";
/**
 * True when the user asked the OS for reduced motion.
 *
 * Hydration-safe: the server (which cannot know the setting) and the first client render both
 * assume "motion allowed", so the HTML matches; React then re-renders with the real value.
 * Motion's own handling (<MotionConfig reducedMotion="user">) already removes movement for
 * reduced-motion users from the first frame, so this hook only fine-tunes what we render.
 */
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

export function useReducedMotionSafe(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
