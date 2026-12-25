/** robots.txt: search engines may read the public pages, never the signed-in areas. */
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const PRIVATE = ["admin", "hire", "worker", "settings", "notifications", "reports", "verify-otp"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...PRIVATE.map((p) => `/*/${p}`)] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
