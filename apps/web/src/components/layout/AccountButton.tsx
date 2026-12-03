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
      className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft font-semibold text-brand transition-transform hover:scale-105"
    >
      {initial}
    </Link>
  );
}
