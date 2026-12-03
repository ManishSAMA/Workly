/** Top bar of the signed-in app: logo, role switcher, language, account. Sticky on every screen size. */
import { Link } from "@/i18n/navigation";
import { AccountButton } from "./AccountButton";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { RoleSwitcher } from "./RoleSwitcher";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur">
      <Link href="/" className="text-lg font-bold tracking-tight text-brand">
        Workly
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
