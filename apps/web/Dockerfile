# Next.js standalone server, multi-stage, runs as a non-root user (Folder Structure §9.1).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS builder
WORKDIR /app
ARG NEXT_PUBLIC_API_BASE=/api/v1
ARG NEXT_PUBLIC_DEMO_MODE=true
# Public address, for robots.txt, the sitemap and link previews.
ARG SITE_URL=https://workly.localhost
ENV NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE NEXT_PUBLIC_DEMO_MODE=$NEXT_PUBLIC_DEMO_MODE SITE_URL=$SITE_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN adduser -D -u 10001 workly
COPY --from=builder --chown=workly /app/.next/standalone ./
COPY --from=builder --chown=workly /app/.next/static ./.next/static
COPY --from=builder --chown=workly /app/public ./public
USER workly
EXPOSE 3000
CMD ["node", "server.js"]
