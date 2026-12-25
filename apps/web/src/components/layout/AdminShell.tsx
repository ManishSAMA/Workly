"use client";
/**
 * Admin console shell: separate from the marketplace shell (SAD §12.4).
 * Sidebar on large screens; a horizontal scrolling menu on small ones. Every area
 * is listed; the API answers 403 where the caller's role does not reach.
 */
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Logo } from "@/components/layout/Logo";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ADMIN_LINKS = [
  ["/admin", "overview"], ["/admin/analytics", "analytics"], ["/admin/reports", "reports"], ["/admin/verification", "verification"],
  ["/admin/users", "users"], ["/admin/jobs", "jobs"], ["/admin/reviews", "reviews"], ["/admin/audit", "audit"],
  ["/admin/roles", "roles"], ["/admin/match-configs", "match"], ["/admin/system", "system"],
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  // On a phone the links scroll sideways: bring the current one into view.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (link) nav.current!.scrollLeft = link.offsetLeft - (nav.current!.clientWidth - link.offsetWidth) / 2;
  }, [pathname]);
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="border-b border-border bg-bg lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 pt-3 lg:pt-5">
          <Logo wordmark={t("brand")} />
          <span className="lg:hidden"><LanguageSwitcher /></span>
        </div>
        <nav ref={nav} aria-label={t("nav")} className="relative flex gap-1 overflow-x-auto p-2 lg:flex-col">
          {ADMIN_LINKS.map(([href, key]) => {
            const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-control px-4 py-2 text-sm transition-colors",
                  active ? "bg-brand font-bold text-brand-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                {t(`links.${key}`)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-1 p-3 lg:block">
          <LanguageSwitcher />
          <Link href="/settings" className="block rounded-control px-4 py-2 text-sm text-muted hover:text-fg">{t("backToApp")}</Link>
        </div>
      </aside>
      <main id="main" className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
    </div>
  );
}
