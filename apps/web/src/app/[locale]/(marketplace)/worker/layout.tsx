/** Worker pages require the `worker` capability. */
import type { ReactNode } from "react";
import { AddRole } from "@/features/account";
import { RequireCapability } from "@/lib/auth/RequireCapability";

export default function WorkerLayout({ children }: { children: ReactNode }) {
  return <RequireCapability cap="worker" fallback={<AddRole cap="worker" />}>{children}</RequireCapability>;
}
