"use client";
/** Round initial in the top bar that opens the account page. Hidden until the session is known. */
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/SessionProvider";

export function AccountButton() {
  const { session } = useSession();
  const t = useTranslations("nav");
  if (!session) return null;
  const initial = (session.user.display_name ?? "").trim().charAt(0).toUpperCase() || "•";
  return (
    <Link
      href="/settings/account"
      aria-label={t("account")}
      className="grid h-12 w-12 place-items-center rounded-full border border-fg bg-surface font-bold text-fg transition-colors hover:bg-surface-2"
    >
      {initial}
    </Link>
  );
}
