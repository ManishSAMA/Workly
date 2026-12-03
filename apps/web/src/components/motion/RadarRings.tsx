/**
 * Instant-dispatch "radar": concentric pulse rings around the job pin while a dispatch round
 * is active (SAD §12.10). CSS keyframes (tailwind.config.ts `animate-radar`), 2 s loop.
 * Reduced motion: static rings plus the text status passed in `label`.
 */
import { cn } from "@/lib/utils";

type RadarRingsProps = {
  active: boolean;
  /** Always shown as text, e.g. "Waiting for 5 workers…", so the state is never motion-only. */
  label: string;
  className?: string;
};

export function RadarRings({ active, label, className }: RadarRingsProps) {
  return (
    <div className={cn("relative flex h-48 w-48 items-center justify-center", className)}>
      {[0, 0.66, 1.33].map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          className={cn("absolute h-full w-full rounded-full border-2 border-brand/40", active && "animate-radar")}
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
      <span className="relative z-10 h-4 w-4 rounded-full bg-brand" aria-hidden="true" />
      <p className="absolute -bottom-8 w-max text-sm text-muted" role="status">
        {label}
      </p>
    </div>
  );
}
