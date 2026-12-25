/**
 * Signed-in marketplace shell (SAD §12.9):
 *   phone   (<768)   top bar + content + bottom tab bar
 *   tablet  (≥768)   top bar + icon rail + content
 *   laptop  (≥1024)  top bar + labelled sidebar + content (max 1200 px, centred at ≥1280)
 */
import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { OfflineBanner } from "./OfflineBanner";
import { SideNav } from "./SideNav";
import { TopBar } from "./TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <TopBar />
      <OfflineBanner />
      <div className="flex">
        <SideNav />
        <main id="main" className="pb-safe-nav min-w-0 flex-1 px-4 py-6 md:px-8 md:pb-10">
          <div className="mx-auto max-w-content">{children}</div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
