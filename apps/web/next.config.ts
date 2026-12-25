/**
 * Next.js configuration (SAD §12, §19.13).
 *
 * - output "standalone": the Docker image runs a small self-contained server.
 * - security headers on every page.
 * - next-intl plugin: loads src/i18n/request.ts for translations.
 * - rewrites: /api/* is forwarded to FastAPI (default http://localhost:8000), so local dev and
 *   local production builds behave like the Docker setup where Caddy routes /api to the API.
 */
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Content Security Policy: only our own scripts run, nobody can frame the site, forms post home.
 * 'unsafe-inline' stays for scripts because Next.js writes inline bootstrap code into static
 * pages; a nonce would make every page dynamic. Pictures may come from the tile server and the
 * photo store, so any https host is allowed for images only. 'unsafe-eval' is for `next dev`.
 */
const dev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${dev ? " http://localhost:*" : ""}`,
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    const target = process.env.API_PROXY_TARGET ?? "http://localhost:8000";
    return [{ source: "/api/:path*", destination: `${target}/api/:path*` }];
  },
};

export default withNextIntl(nextConfig);
