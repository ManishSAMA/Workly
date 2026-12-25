"use client";
/** Star rating: `Stars` shows a score out of five, `StarInput` lets the user give one. */
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export function Stars({ score, className }: { score: number; className?: string }) {
  const t = useTranslations("publicWorker");
  return (
    <span className={cn("inline-flex", className)} role="img" aria-label={t("scoreOf", { score })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" className={cn("h-4 w-4", n <= Math.round(score) ? "fill-current text-accent" : "text-border")} />
      ))}
    </span>
  );
}

export function StarInput({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const t = useTranslations("assignments");
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={t("stars", { count: n })}
          onClick={() => onChange(n)}
          className={cn(
            "grid h-12 w-12 place-items-center transition-[transform,color] duration-150 active:scale-90",
            n <= value ? "text-accent" : "text-border hover:text-accent/60",
          )}
        >
          <Icon name="star" className="h-8 w-8 fill-current" />
        </button>
      ))}
    </div>
  );
}
