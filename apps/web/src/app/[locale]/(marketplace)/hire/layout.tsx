/** Hiring pages require the `demand` capability. */
import type { ReactNode } from "react";
import { RequireCapability } from "@/lib/auth/RequireCapability";

export default function HireLayout({ children }: { children: ReactNode }) {
  return <RequireCapability cap="demand">{children}</RequireCapability>;
}
