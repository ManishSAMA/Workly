"use client";
/**
 * useLabels: turns API codes and values into text in the current language (English or Hindi).
 * Status and unit codes come from messages "status" and "unit"; an unknown code falls back to
 * a readable form of the code, so a new backend status never breaks a screen.
 */
import { useLocale, useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/errors";
import { formatPaise } from "@/lib/format/money";
import { humanize } from "@/lib/utils";

type Named = { label_en?: string; label_hi?: string | null; name_en?: string; name_hi?: string | null };

export function useLabels() {
  const locale = useLocale();
  const ts = useTranslations("status");
  const tu = useTranslations("unit");
  const te = useTranslations("errors");
  const tt = useTranslations("time");
  const hi = locale === "hi";

  const status = (code: string | null | undefined) => (code && ts.has(code) ? ts(code) : humanize(code));
  const unit = (code: string | null | undefined) => (code && tu.has(code) ? tu(code) : String(code ?? "").toLowerCase());

  return {
    locale,
    status,
    unit,
    /** "₹800 / day" */
    pay: (paise: number, payUnit: string) => `${formatPaise(paise)} / ${unit(payUnit)}`,
    /** Trade or skill label (label_en / label_hi) in the current language. */
    label: (r: Named | null | undefined) => (hi && r?.label_hi ? r.label_hi : (r?.label_en ?? "")),
    /** Locality name (name_en / name_hi) in the current language. */
    place: (r: Named | null | undefined) => (hi && r?.name_hi ? r.name_hi : (r?.name_en ?? "")),
    /** One readable line for an API error: a known code gets its own text, others the code. */
    error: (e: unknown) => {
      if (!(e instanceof ApiError)) return te("network");
      return te.has(e.code) ? te(e.code) : `${humanize(e.code)} (${e.status})`;
    },
    /** Short time until `iso`: "9 min", "2 h" or "expired". */
    timeLeft: (iso: string, now: number) => {
      const min = Math.ceil((new Date(iso).getTime() - now) / 60000);
      if (min <= 0) return tt("expired");
      return min < 60 ? tt("min", { n: min }) : tt("h", { n: Math.round(min / 60) });
    },
    /** "12 min ago" / "12 मिनट पहले", then the date after a day. */
    ago: (iso: string, now: number = Date.now()) => {
      const min = Math.floor((now - new Date(iso).getTime()) / 60000);
      const rtf = new Intl.RelativeTimeFormat(hi ? "hi-IN" : "en-IN", { numeric: "auto", style: "short" });
      if (min < 60) return rtf.format(-Math.max(min, 0), "minute");
      if (min < 24 * 60) return rtf.format(-Math.floor(min / 60), "hour");
      return dateTime(iso, hi);
    },
    dateTime: (iso: string) => dateTime(iso, hi),
  };
}

function dateTime(iso: string, hi: boolean): string {
  return new Intl.DateTimeFormat(hi ? "hi-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}
