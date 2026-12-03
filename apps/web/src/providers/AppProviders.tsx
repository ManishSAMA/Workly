"use client";
/**
 * All client-side providers in one place, used by app/[locale]/layout.tsx.
 * Order: data (Query) outside, then the session bootstrap, presentation (Motion) inside.
 */
import type { ReactNode } from "react";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { MotionProvider } from "./MotionProvider";
import { QueryProvider } from "./QueryProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <SessionProvider>
        <MotionProvider>{children}</MotionProvider>
      </SessionProvider>
    </QueryProvider>
  );
}
