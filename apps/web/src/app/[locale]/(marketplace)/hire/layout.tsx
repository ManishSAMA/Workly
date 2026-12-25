/** Hiring pages require the `demand` capability. */
import type { ReactNode } from "react";
import { AddRole } from "@/features/account";
import { RequireCapability } from "@/lib/auth/RequireCapability";

export default function HireLayout({ children }: { children: ReactNode }) {
  return <RequireCapability cap="demand" fallback={<AddRole cap="demand" />}>{children}</RequireCapability>;
}
