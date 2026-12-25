/** Sitemap of the public pages, with the English and Hindi version of each. */
import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site";

const PAGES = ["", "/register", "/sign-in", "/policies/privacy", "/policies/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((page) => ({
    url: `${SITE_URL}/en${page}`,
    alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, `${SITE_URL}/${l}${page}`])) },
  }));
}
