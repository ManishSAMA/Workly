"use client";
/** A line at the top of the page while the browser is offline. */
import { useTranslations } from "next-intl";
import { useOnline } from "@/hooks/useOnline";

export function OfflineBanner() {
  const t = useTranslations("common2");
  if (useOnline()) return null;
  return (
    <p role="status" className="sticky top-16 z-10 border-b border-fg bg-warning px-4 py-2 text-center text-sm font-bold text-surface">
      {t("offline")}
    </p>
  );
}
