/**
 * Navigation items for each role. Shared by BottomNav (mobile) and SideNav (tablet/desktop),
 * so both always show the same destinations. `labelKey` is a key in messages/*.json → "nav".
 */
import type { IconName } from "@/components/ui/Icon";
import type { Role } from "@/types";

/** `also`: other paths that belong to the item, so it stays highlighted there. */
export type NavItem = { href: string; labelKey: string; icon: IconName; also?: string[] };

export const NAV_ITEMS: Record<Role, NavItem[]> = {
  worker: [
    { href: "/worker/dashboard", labelKey: "home", icon: "home" },
    { href: "/worker/jobs", labelKey: "findJobs", icon: "search", also: ["/worker/applications"] },
    { href: "/worker/assignments", labelKey: "myWork", icon: "briefcase" },
    { href: "/notifications", labelKey: "inbox", icon: "bell" },
    { href: "/worker/profile", labelKey: "profile", icon: "user", also: ["/worker/portfolio", "/worker/availability", "/worker/work-history", "/worker/reviews", "/worker/onboarding"] },
  ],
  hire: [
    { href: "/hire/dashboard", labelKey: "myJobs", icon: "briefcase", also: ["/hire/jobs"] },
    { href: "/hire/workers", labelKey: "findWorkers", icon: "search" },
    { href: "/hire/jobs/new", labelKey: "postJob", icon: "plus" },
    { href: "/hire/assignments", labelKey: "hired", icon: "check", also: ["/hire/reviews"] },
    { href: "/notifications", labelKey: "inbox", icon: "bell" },
  ],
};

/** The item to highlight: the longest path that prefixes the path (/hire/jobs/new beats /hire/jobs). */
export function activeHref(items: NavItem[], pathname: string): string | undefined {
  return items
    .flatMap((i) => [i.href, ...(i.also ?? [])].map((path) => ({ path, href: i.href })))
    .filter((x) => pathname === x.path || pathname.startsWith(`${x.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]?.href;
}

/** Shared screens (/notifications, /settings) keep the side the user came from. */
let lastRole: Role = "worker";

/** The role is read from the URL: /hire/... is the hiring side, /worker/... the worker side. */
export function roleFromPath(pathname: string): Role {
  if (pathname.startsWith("/hire")) lastRole = "hire";
  else if (pathname.startsWith("/worker")) lastRole = "worker";
  return lastRole;
}
