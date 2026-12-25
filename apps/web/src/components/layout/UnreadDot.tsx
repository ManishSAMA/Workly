"use client";
/** The number of unread notifications on the inbox icon; nothing when there are none. */
import { useTranslations } from "next-intl";
import { useUnread } from "@/hooks/useUnread";

export function UnreadDot() {
  const t = useTranslations("nav");
  const n = useUnread();
  if (!n) return null;
  return (
    <span className="absolute right-2 top-0 grid lg:right-3 lg:top-1/2 lg:-translate-y-1/2 h-5 min-w-5 place-items-center rounded-full border border-fg bg-accent px-1 font-mono text-[0.6875rem] font-bold leading-none text-accent-fg num">
      {n > 99 ? "99+" : n}
      <span className="sr-only"> {t("unread")}</span>
    </span>
  );
}
