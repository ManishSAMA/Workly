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

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=(self)" },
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
