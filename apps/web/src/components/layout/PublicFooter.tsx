/** Footer for public pages. */
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function PublicFooter() {
  const t = await getTranslations("public");
  return (
    <footer className="border-t border-border py-8 text-sm text-muted">
      <div className="mx-auto flex max-w-content flex-col gap-3 px-4 sm:flex-row sm:justify-between">
        <p>© 2026 Workly</p>
        <nav className="flex gap-4" aria-label={t("policies")}>
          <Link href="/policies/privacy" className="hover:text-fg">{t("privacy")}</Link>
          <Link href="/policies/terms" className="hover:text-fg">{t("terms")}</Link>
        </nav>
      </div>
    </footer>
  );
}
