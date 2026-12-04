"use client";
/** Switches between English and Hindi while staying on the same page. */
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

export function LanguageSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("common");
  const other = locale === "en" ? "hi" : "en";
  return (
    <Link
      href={pathname}
      locale={other}
      className="inline-flex min-h-touch items-center rounded-control px-3 text-sm font-medium text-muted hover:text-fg"
      aria-label={t("switchLanguage")}
    >
      {other === "hi" ? "हिन्दी" : "English"}
    </Link>
  );
}
