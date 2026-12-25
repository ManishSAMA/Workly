"use client";
/**
 * Mobile navigation bar (< 768 px): icon + label, and a 64×32 ink tab
 * behind the active icon that springs between tabs (shared layoutId). Sits above the phone's
 * home indicator (safe-area inset).
 */
import { m } from "motion/react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { spring } from "@/components/motion/tokens";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { UnreadDot } from "./UnreadDot";
import { activeHref, NAV_ITEMS, roleFromPath } from "./nav-items";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const items = NAV_ITEMS[roleFromPath(pathname)];
  const current = activeHref(items, pathname);
  return (
    <nav aria-label={t("main")} className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface md:hidden">
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[4.5rem] flex-col items-center justify-center gap-1 px-1 text-xs",
                  active ? "font-bold text-fg" : "font-medium text-muted",
                )}
              >
                <span className="relative grid h-8 w-16 place-items-center">
                  {active ? (
                    <m.span layoutId="bottom-nav-active" transition={spring.bouncy} className="absolute inset-0 rounded-control bg-brand" />
                  ) : null}
                  <Icon name={item.icon} className={cn("relative h-6 w-6", active && "text-brand-fg")} />
                  {item.labelKey === "inbox" ? <UnreadDot /> : null}
                </span>
                <span className="max-w-full truncate">{t(item.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
