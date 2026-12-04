"use client";
/**
 * Switches between the worker side and the hiring side (a user may hold both capabilities).
 * The pill slides under the selected role.
 */
import { m } from "motion/react";
import { useTranslations } from "next-intl";
import { spring } from "@/components/motion/tokens";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { roleFromPath } from "./nav-items";

export function RoleSwitcher() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const role = roleFromPath(pathname);
  const options = [
    { role: "worker", href: "/worker/dashboard", label: t("roleWorker") },
    { role: "hire", href: "/hire/dashboard", label: t("roleHire") },
  ] as const;
  return (
    <div role="group" aria-label={t("role")} className="flex rounded-control border border-border bg-surface p-1 text-sm">
      {options.map((o) => (
        <Link
          key={o.role}
          href={o.href}
          aria-current={role === o.role ? "true" : undefined}
          className={cn("relative flex min-h-touch items-center rounded-control px-4 font-semibold", role === o.role ? "text-brand-fg" : "text-muted")}
        >
          {role === o.role ? (
            <m.span layoutId="role-pill" transition={spring.bouncy} className="absolute inset-0 rounded-control bg-brand" />
          ) : null}
          <span className="relative">{o.label}</span>
        </Link>
      ))}
    </div>
  );
}
