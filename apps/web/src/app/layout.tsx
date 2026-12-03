/**
 * Root layout. The <html> element lives in app/[locale]/layout.tsx because its `lang`
 * attribute depends on the URL's locale; this file only imports the global CSS.
 */
import type { ReactNode } from "react";
import "@/styles/globals.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
