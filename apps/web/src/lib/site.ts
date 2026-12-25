/** Public address of the site, for robots.txt, the sitemap and link previews. Set SITE_URL at build time. */
export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
