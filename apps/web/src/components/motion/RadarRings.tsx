/**
 * Instant-dispatch "radar": concentric pulse rings around the job pin while a dispatch round
 * is active (SAD §12.10). CSS keyframes (tailwind.config.ts `animate-radar`), 2 s loop.
 * The rings grow to 2.4x, so the box clips them: the radar never widens the page on phones.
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
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <div className="relative flex h-40 w-40 items-center justify-center overflow-hidden rounded-full">
        {[0, 0.66, 1.33].map((delay) => (
          <span
            key={delay}
            aria-hidden="true"
            className={cn("absolute h-16 w-16 rounded-full border-2 border-brand/50", active && "animate-radar")}
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
        <span className="relative z-10 h-4 w-4 rounded-full bg-brand shadow-[0_0_0_6px_rgb(var(--color-brand)/0.15)]" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium" role="status">
        {label}
      </p>
    </div>
  );
}
