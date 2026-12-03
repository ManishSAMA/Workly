/** Admin console: separate shell (SAD §12.4); each page also checks its own permission. */
import type { ReactNode } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { RequirePermission } from "@/lib/auth/RequirePermission";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequirePermission>
      <AdminShell>{children}</AdminShell>
    </RequirePermission>
  );
}
