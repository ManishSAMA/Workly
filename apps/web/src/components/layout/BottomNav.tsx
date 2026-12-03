"use client";
/**
 * Mobile bottom tab bar (< 768 px, SAD §12.9). Sits above the phone's home indicator
 * (safe-area inset). The active tab's highlight slides between tabs (shared layoutId).
 */
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { spring } from "@/components/motion/tokens";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { activeHref, NAV_ITEMS, roleFromPath } from "./nav-items";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const items = NAV_ITEMS[roleFromPath(pathname)];
  const current = activeHref(items, pathname);
  return (
    <nav
      aria-label={t("main")}
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[3.75rem] flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-brand" : "text-muted",
                )}
              >
                {active ? (
                  <motion.span layoutId="bottom-nav-active" transition={spring.gentle}
                    className="absolute top-0 h-0.5 w-10 rounded-full bg-brand" />
                ) : null}
                <Icon name={item.icon} />
                {t(item.labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
