/**
 * Workly mark and wordmark (Workshop Craft): an ink tile with a marigold "W", a condensed
 * capital wordmark, and a ruled DEMO tag beside it while the demo build runs.
 * Drawn in SVG so it stays sharp and costs no request.
 */
import { useTranslations } from "next-intl";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

export function Logo({ className, wordmark = "Workly" }: { className?: string; wordmark?: string | false }) {
  const t = useTranslations("common");
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        {/* Edge keeps the ink tile visible on the dark charcoal theme. */}
        <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="6" fill="rgb(21 20 18)" stroke="rgb(var(--color-border))" strokeWidth="1.5" />
        <path d="M8.5 10.5 11.6 22l4.4-8.4 4.4 8.4 3.1-11.5" fill="none" stroke="rgb(255 176 0)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {wordmark ? <span className="text-xl font-extrabold uppercase tracking-tight text-fg [font-stretch:85%]">{wordmark}</span> : null}
      {env.NEXT_PUBLIC_DEMO_MODE ? <span className="spec text-muted [border-color:currentColor]">{t("demo")}</span> : null}
    </span>
  );
}
