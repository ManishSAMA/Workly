/**
 * DistanceRuler: a measuring-tape strip from 0 to `maxKm` with a tag for each worker at their
 * distance (Workshop Craft signature). Ticks are CSS gradients, so it scales to any width.
 * Every tag also carries its distance as text, so the ruler is never the only way to read it.
 */
import { cn } from "@/lib/utils";

export type RulerMark = { id: string; label: string; km: number; highlight?: boolean };

export function DistanceRuler({ marks, maxKm = 5, title, className }: { marks: RulerMark[]; maxKm?: number; title: string; className?: string }) {
  const pct = (km: number) => `${Math.min(Math.max(km / maxKm, 0), 1) * 96 + 2}%`;
  return (
    <div className={cn("grid grid-cols-[auto_1fr] items-stretch border-y border-fg bg-accent text-accent-fg", className)}>
      <p className="flex items-center border-r border-fg px-4 text-sm font-extrabold uppercase [font-stretch:85%] md:px-8">{title}</p>
      <div className="relative h-16 overflow-hidden">
        {/* minor ticks every 0.1 km, major every 1 km */}
        <div
          aria-hidden="true"
          className="absolute inset-x-[2%] top-0 h-3"
          style={{ backgroundImage: `repeating-linear-gradient(to right, currentColor 0 1.5px, transparent 1.5px ${100 / (maxKm * 10)}%)` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-[2%] top-0 h-6"
          style={{ backgroundImage: `repeating-linear-gradient(to right, currentColor 0 1.5px, transparent 1.5px ${100 / maxKm}%)` }}
        />
        {Array.from({ length: maxKm + 1 }, (_, km) => (
          <span key={km} aria-hidden="true" className="absolute bottom-1.5 -translate-x-1/2 font-mono text-[0.6875rem] font-bold" style={{ left: pct(km) }}>
            {km === 0 ? "0 KM" : km}
          </span>
        ))}
        <ul>
          {marks.map((m) => (
            <li
              key={m.id}
              className={cn("spec absolute top-4 -translate-x-1/2 border-accent-fg num", m.highlight ? "bg-accent-fg text-accent" : "bg-surface text-fg")}
              style={{ left: pct(m.km) }}
            >
              {m.label} <span className="sr-only">{m.km} km</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
