/**
 * Product analytics: only approved event names are sent (backend analytics/event_catalogue.py).
 * Loss-tolerant: failures are ignored and never block the user.
 */
import { env } from "@/lib/env";

export type AnalyticsEvent = "landing_viewed" | "sign_in_started" | "job_post_started";

export function track(event: AnalyticsEvent, properties: Record<string, string | number | boolean> = {}): void {
  void fetch(`${env.NEXT_PUBLIC_API_BASE}/analytics/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: event, properties }),
    keepalive: true,
  }).catch(() => undefined);
}
