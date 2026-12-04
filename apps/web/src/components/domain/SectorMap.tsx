/**
 * SectorMap: an illustrative street grid in the style of a Gurugram sector map. It is a
 * backdrop for proximity (pins and distance tags are laid over it by the caller), not a real
 * map: no tiles, no network, no location data, so it costs nothing on slow phones.
 * Strokes use currentColor; the caller sets the ink (e.g. text-fg/80).
 */
import { cn } from "@/lib/utils";

export function SectorMap({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1280 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={cn("h-full w-full", className)}>
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        {/* main roads */}
        <path d="M-20 120H1300M-20 300C300 290 600 320 1300 300M-20 470H1300M-20 590H1300" strokeWidth="14" opacity=".16" />
        <path d="M150-20V660M420-20C430 200 410 400 425 660M700-20V660M980-20C970 250 995 420 985 660M1180-20V660" strokeWidth="14" opacity=".16" />
        {/* lanes */}
        <path d="M-20 210H1300M-20 385H1300M285-20V660M560-20V660M840-20V660M1080-20V660" strokeWidth="4" opacity=".13" />
        {/* the diagonal expressway */}
        <path d="M-40 640 1320-10" strokeWidth="30" opacity=".09" />
      </g>
      <g fill="currentColor" opacity=".07">
        <rect x="590" y="215" width="230" height="150" rx="6" />
        <rect x="870" y="400" width="190" height="60" rx="6" />
      </g>
    </svg>
  );
}
