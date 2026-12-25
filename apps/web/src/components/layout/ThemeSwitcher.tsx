"use client";
/**
 * System / Light / Dark (DESIGN.md: System is the default). The choice is kept in
 * localStorage["workly-theme"] and applied as <html data-theme>; THEME_SCRIPT in the locale
 * layout applies it before the first paint, so there is no flash of the wrong theme.
 */
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const KEY = "workly-theme";
const CHOICES = ["system", "light", "dark"] as const;
type Choice = (typeof CHOICES)[number];

/** Runs inline at the top of <body>: sets data-theme from the saved choice ("system" leaves it unset). */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeSwitcher() {
  const t = useTranslations("theme");
  const [choice, setChoice] = useState<Choice>("system");
  useEffect(() => setChoice((localStorage.getItem(KEY) as Choice) || "system"), []);

  const pick = (c: Choice) => {
    setChoice(c);
    if (c === "system") {
      localStorage.removeItem(KEY);
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem(KEY, c);
      document.documentElement.dataset.theme = c;
    }
  };

  return (
    <div role="radiogroup" aria-label={t("label")} className="inline-flex rounded-control border border-border bg-surface p-1">
      {CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={choice === c}
          onClick={() => pick(c)}
          className={cn(
            "min-h-touch rounded-control px-4 text-sm font-semibold transition-colors duration-150",
            choice === c ? "bg-brand text-brand-fg" : "text-muted hover:text-fg",
          )}
        >
          {t(c)}
        </button>
      ))}
    </div>
  );
}
