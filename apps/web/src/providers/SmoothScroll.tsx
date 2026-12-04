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
    // lerp 0.2: the page catches up with the wheel in about 150 ms, so scrolling still feels direct.
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.2 });
    return () => lenis.destroy();
  }, []);
  return null;
}
