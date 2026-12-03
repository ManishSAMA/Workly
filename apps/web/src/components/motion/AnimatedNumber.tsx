"use client";
/**
 * Counts a number up from 0 to `value` (match score, landing-page counters) in 400 ms.
 * Reduced motion: shows the final number immediately.
 */
import { animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ease } from "./tokens";
import { useReducedMotionSafe } from "./useReducedMotionSafe";

type AnimatedNumberProps = {
  value: number;
  /** Formats the in-between values, e.g. (n) => `${Math.round(n)}%`. */
  format?: (n: number) => string;
  className?: string;
};

export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString("en-IN"), className }: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotionSafe();
  // Start from the final value so the server HTML (and no-JS readers) show the real number;
  // the count-up starts from 0 once the number scrolls into view.
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    if (!inView) return;
    const controls = animate(0, value, { duration: 0.4, ease: ease.standard, onUpdate: setShown });
    return () => controls.stop();
  }, [inView, reduced, value]);

  return (
    <span ref={ref} className={className}>
      {format(shown)}
    </span>
  );
}
