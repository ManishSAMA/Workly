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
    { href: "/hire/jobs/new", labelKey: "postJob", icon: "plus" },
    { href: "/hire/jobs", labelKey: "myJobs", icon: "briefcase" },
    { href: "/hire/assignments", labelKey: "hired", icon: "check" },
    { href: "/notifications", labelKey: "inbox", icon: "bell" },
  ],
};

/** The item to highlight: the longest href that prefixes the path (/hire/jobs/new beats /hire/jobs). */
export function activeHref(items: NavItem[], pathname: string): string | undefined {
  return items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Shared screens (/notifications, /settings) keep the side the user came from. */
let lastRole: Role = "worker";

/** The role is read from the URL: /hire/... is the hiring side, /worker/... the worker side. */
export function roleFromPath(pathname: string): Role {
  if (pathname.startsWith("/hire")) lastRole = "hire";
  else if (pathname.startsWith("/worker")) lastRole = "worker";
  return lastRole;
}
