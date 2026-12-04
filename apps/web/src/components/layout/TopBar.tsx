/** Top bar of the signed-in app: logo, role switcher, language, account. Sticky on every screen size. */
import { Link } from "@/i18n/navigation";
import { AccountButton } from "./AccountButton";
import { Logo } from "./Logo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { RoleSwitcher } from "./RoleSwitcher";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-bg px-4 md:px-6">
      <Link href="/" aria-label="Workly" className="rounded-control">
        <Logo wordmark={false} className="sm:hidden" />
        <Logo className="hidden sm:inline-flex" />
      </Link>
      <div className="flex items-center gap-2">
        <RoleSwitcher />
        <span className="hidden sm:inline">
          <LanguageSwitcher />
        </span>
        <AccountButton />
      </div>
    </header>
  );
}
