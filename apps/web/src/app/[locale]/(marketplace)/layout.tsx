/**
 * Signed-in marketplace: responsive AppShell (bottom tabs on phones, sidebar on larger screens).
 * Every page here needs a session; RequireSignIn redirects to /sign-in?next=… otherwise.
 * Worker and hiring sections add RequireCapability in their own layouts.
 */
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RequireSignIn } from "@/lib/auth/RequireCapability";

export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <RequireSignIn>{children}</RequireSignIn>
    </AppShell>
  );
}
