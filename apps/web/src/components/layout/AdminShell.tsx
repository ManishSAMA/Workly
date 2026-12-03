/**
 * Admin console shell: separate from the marketplace shell (SAD §12.4).
 * Sidebar on large screens; a horizontal scrolling menu on small ones.
 */
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

const ADMIN_LINKS = [
  ["/admin", "Overview"], ["/admin/users", "Users"], ["/admin/jobs", "Jobs"],
  ["/admin/verification", "Verification"], ["/admin/reviews", "Reviews"], ["/admin/reports", "Reports"],
  ["/admin/analytics", "Analytics"], ["/admin/audit", "Audit log"], ["/admin/system", "System"],
  ["/admin/match-configs", "Match configs"], ["/admin/roles", "Roles"],
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="border-b border-border bg-surface lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:border-b-0 lg:border-r">
        <p className="px-4 pt-4 text-sm font-bold text-brand">Workly Admin</p>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto p-2 lg:flex-col">
          {ADMIN_LINKS.map(([href, label]) => (
            <Link key={href} href={href}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted hover:bg-bg hover:text-fg">
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <main id="main" className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
    </div>
  );
}
