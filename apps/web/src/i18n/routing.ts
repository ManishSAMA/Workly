/**
 * Supported languages (SAD §12): English and Hindi. URLs always carry the locale: /en/..., /hi/...
 */
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "hi"],
  defaultLocale: "en",
});

export type Locale = (typeof routing.locales)[number];
