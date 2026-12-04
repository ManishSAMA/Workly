"use client";
/**
 * A thin marigold bar at the top of the window while a page change is on its way.
 *
 * The App Router has no "navigation started" event, so a click on an in-app link starts the bar
 * and the next pathname finishes it. A tap gets visible feedback at once, even when the next
 * page waits on a slow network. Reduced motion: the bar shows and hides without sliding.
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function NavProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "going" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      clearTimeout(timer.current);
      setState("going");
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page is here: run the bar to the end, then hide it.
  useEffect(() => {
    setState((s) => (s === "going" ? "done" : s));
    timer.current = setTimeout(() => setState("idle"), 350);
    return () => clearTimeout(timer.current);
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-accent motion-safe:transition-[transform,opacity] motion-safe:ease-out"
      style={{
        transform: `scaleX(${state === "going" ? 0.7 : state === "done" ? 1 : 0})`,
        opacity: state === "idle" ? 0 : 1,
        transitionDuration: state === "going" ? "2.5s" : "250ms",
      }}
    />
  );
}
