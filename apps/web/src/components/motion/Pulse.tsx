/**
 * A small pulsing dot (recording indicator, "available now" status).
 * Pure CSS so it costs nothing on low-end phones; globals.css turns it off for reduced motion.
 */
import { cn } from "@/lib/utils";

export function Pulse({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-3 w-3", className)} aria-hidden="true">
      <span className="motion-safe-pulse absolute inline-flex h-full w-full rounded-full bg-success opacity-60" />
      <span className="relative inline-flex h-3 w-3 rounded-full bg-success" />
    </span>
  );
}
