"use client";
/**
 * Side navigation (Material 3 rail / drawer pattern): an icon rail on tablets (md, ≥768 px) that becomes a full sidebar with
 * labels on laptops (lg, ≥1024 px) — SAD §12.9. Hidden on phones (BottomNav is used there).
 */
import { m } from "motion/react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { spring } from "@/components/motion/tokens";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { UnreadDot } from "./UnreadDot";
import { activeHref, NAV_ITEMS, roleFromPath } from "./nav-items";

export function SideNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const items = NAV_ITEMS[roleFromPath(pathname)];
  const current = activeHref(items, pathname);
  return (
    <nav
      aria-label={t("main")}
      className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-24 shrink-0 border-r border-border bg-bg px-2 py-4 md:block lg:w-64 lg:px-3"
    >
      <ul className="space-y-1">
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={t(item.labelKey)}
                className={cn(
                  "relative flex min-h-[3.5rem] items-center justify-center gap-3 rounded-control px-4 text-sm lg:justify-start",
                  active ? "font-bold text-brand-fg" : "font-medium text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                {active ? (
                  <m.span layoutId="side-nav-active" transition={spring.bouncy}
                    className="absolute inset-0 rounded-control bg-brand" />
                ) : null}
                <Icon name={item.icon} className="relative h-6 w-6" />
                {item.labelKey === "inbox" ? <UnreadDot /> : null}
                {/* Outer span keeps the label above the active background; the inner one hides it on the rail. */}
                <span className="relative">
                  <span className="sr-only lg:not-sr-only">{t(item.labelKey)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
