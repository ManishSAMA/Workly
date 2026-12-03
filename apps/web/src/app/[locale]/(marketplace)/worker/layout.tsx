/** Worker pages require the `worker` capability. */
import type { ReactNode } from "react";
import { RequireCapability } from "@/lib/auth/RequireCapability";

export default function WorkerLayout({ children }: { children: ReactNode }) {
  return <RequireCapability cap="worker">{children}</RequireCapability>;
}
