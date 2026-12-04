/** Header for public pages (landing, sign-in). */
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";
import { buttonStyles } from "@/components/ui/Button";

export async function PublicHeader() {
  const t = await getTranslations("public");
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-bg">
      <div className="mx-auto flex h-16 max-w-content items-center justify-between px-4">
        <Link href="/" aria-label="Workly" className="rounded-control"><Logo /></Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <Link href="/sign-in"
            className={buttonStyles("primary", "min-h-11 shadow-none")}>
            {t("signIn")}
          </Link>
        </div>
      </div>
    </header>
  );
}
