/**
 * Detects the visitor's language and redirects "/" to "/en" or "/hi" (next-intl).
 * API calls, Next.js internals and static files are excluded by the matcher.
 */
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
