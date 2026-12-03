/**
 * A template re-mounts on every navigation (unlike a layout), so the page-enter animation
 * plays on each route change inside the marketplace shell (SAD §12.10).
 */
import type { ReactNode } from "react";
import { PageTransition } from "@/components/motion/PageTransition";

export default function MarketplaceTemplate({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
