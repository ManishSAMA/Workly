/** Header for public pages (landing, sign-in). */
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "./LanguageSwitcher";

export async function PublicHeader() {
  const t = await getTranslations("public");
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-content items-center justify-between px-4">
        <Link href="/" className="text-xl font-bold tracking-tight text-brand">Workly</Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <Link href="/sign-in"
            className="inline-flex min-h-touch items-center rounded-pill bg-brand px-4 text-sm font-semibold text-brand-fg">
            {t("signIn")}
          </Link>
        </div>
      </div>
    </header>
  );
}
