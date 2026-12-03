"use client";
/**
 * Admin console shell: separate from the marketplace shell (SAD §12.4).
 * Sidebar on large screens; a horizontal scrolling menu on small ones. Only the areas with a
 * working backend are listed (reviews, reports, analytics, system and match configs are later).
 */
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ADMIN_LINKS = [
  ["/admin", "overview"], ["/admin/users", "users"], ["/admin/verification", "verification"],
  ["/admin/jobs", "jobs"], ["/admin/audit", "audit"], ["/admin/roles", "roles"],
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="border-b border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 pt-3 lg:pt-5">
          <p className="text-sm font-bold text-brand">{t("brand")}</p>
          <span className="lg:hidden"><LanguageSwitcher /></span>
        </div>
        <nav aria-label={t("nav")} className="flex gap-1 overflow-x-auto p-2 lg:flex-col">
          {ADMIN_LINKS.map(([href, key]) => {
            const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "bg-brand-soft font-semibold text-brand" : "text-muted hover:bg-bg hover:text-fg",
                )}
              >
                {t(`links.${key}`)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-1 p-3 lg:block">
          <LanguageSwitcher />
          <Link href="/settings" className="block rounded-lg px-3 py-2 text-sm text-muted hover:text-fg">{t("backToApp")}</Link>
        </div>
      </aside>
      <main id="main" className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
    </div>
  );
}
