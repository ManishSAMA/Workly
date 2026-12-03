/**
 * Signed-in marketplace: responsive AppShell (bottom tabs on phones, sidebar on larger screens).
 * Every page here needs a session; RequireSignIn redirects to /sign-in?next=… otherwise.
 * Worker and hiring sections add RequireCapability in their own layouts.
 * ConsentGate shows the Terms card first while TERMS_PRIVACY is still pending.
 */
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ConsentGate } from "@/features/privacy";
import { RequireSignIn } from "@/lib/auth/RequireCapability";

export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <RequireSignIn>
        <ConsentGate>{children}</ConsentGate>
      </RequireSignIn>
    </AppShell>
  );
}
