/**
 * Navigation items for each role. Shared by BottomNav (mobile) and SideNav (tablet/desktop),
 * so both always show the same destinations. `labelKey` is a key in messages/*.json → "nav".
 */
import type { IconName } from "@/components/ui/Icon";
import type { Role } from "@/types";

export type NavItem = { href: string; labelKey: string; icon: IconName };

export const NAV_ITEMS: Record<Role, NavItem[]> = {
  worker: [
    { href: "/worker/dashboard", labelKey: "home", icon: "home" },
    { href: "/worker/jobs", labelKey: "findJobs", icon: "search" },
    { href: "/worker/assignments", labelKey: "myWork", icon: "briefcase" },
    { href: "/notifications", labelKey: "inbox", icon: "bell" },
    { href: "/worker/profile", labelKey: "profile", icon: "user" },
  ],
  hire: [
    { href: "/hire/dashboard", labelKey: "home", icon: "home" },
    { href: "/hire/workers", labelKey: "findWorkers", icon: "search" },
    { href: "/hire/jobs", labelKey: "myJobs", icon: "briefcase" },
    { href: "/notifications", labelKey: "inbox", icon: "bell" },
    { href: "/settings", labelKey: "settings", icon: "settings" },
  ],
};

/** The role is read from the URL: /hire/... is the hiring side; everything else is the worker side. */
export function roleFromPath(pathname: string): Role {
  return pathname.startsWith("/hire") ? "hire" : "worker";
}
