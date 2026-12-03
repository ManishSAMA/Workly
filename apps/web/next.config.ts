/**
 * Next.js configuration (SAD §12, §19.13).
 *
 * - output "standalone": the Docker image runs a small self-contained server.
 * - security headers on every page.
 * - next-intl plugin: loads src/i18n/request.ts for translations.
 * - rewrites: in development (`npm run dev` on the host) /api/* is forwarded to the FastAPI
 *   server, so the browser sees one origin exactly as it does behind Caddy in Docker.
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
    const target = process.env.API_PROXY_TARGET;
    return target ? [{ source: "/api/:path*", destination: `${target}/api/:path*` }] : [];
  },
};

export default withNextIntl(nextConfig);
