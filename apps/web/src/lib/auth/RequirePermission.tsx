"use client";
/**
 * Shows admin screens only to holders of an admin permission (e.g. "reviews.moderate").
 * The server is authoritative (SAD §12.3). Starter behaviour: lets everyone through.
 */
import type { ReactNode } from "react";

export function RequirePermission({ children }: { permission?: string; children: ReactNode }) {
  return <>{children}</>;
}
