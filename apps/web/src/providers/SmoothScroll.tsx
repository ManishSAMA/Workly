"use client";
/**
 * Lenis smooth scrolling (architecture v0.3). Off when the user asks for reduced motion and on
 * touch devices (Lenis leaves native touch scrolling alone by default), so phones keep their
 * own momentum. Anchor links and the skip link still work (`anchors: true`).
 */
import Lenis from "lenis";
import { useEffect } from "react";

export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.12 });
    return () => lenis.destroy();
  }, []);
  return null;
}
