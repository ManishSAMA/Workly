/** Where a notification leads. `side` is the half of the app the kind belongs to. */
import type { Row } from "@/lib/api/marketplace";

/** Kinds only a hirer gets. Kinds both sides get (cancelled, reviews) follow the user's current side. */
const HIRER_KINDS = new Set(["OFFER_ACCEPTED", "DISPATCH_FALLBACK", "APPLICATION_RECEIVED", "COMPLETION_PENDING", "JOB_EXPIRED", "JOB_SUSPENDED"]);
const WORKER_KINDS = new Set(["OFFER_RECEIVED", "OFFER_FILLED", "APPLICATION_SELECTED", "APPLICATION_REJECTED", "APPLICATION_EXPIRED"]);

export function linkFor(n: Row, current: "worker" | "hire"): string | null {
  const side = HIRER_KINDS.has(n.kind) ? "hire" : WORKER_KINDS.has(n.kind) ? "worker" : current;
  const d = n.data ?? {};
  if (n.kind === "REPORT_RESOLVED") return d.report_id ? `/reports/${d.report_id}` : "/reports";
  if (n.kind === "VERIFICATION_DECIDED") return "/settings/verification";
  if (n.kind === "ACCOUNT_DELETION") return "/settings/privacy";
  if (n.kind === "REVIEW_RECEIVED") return `/${side}/reviews`;
  if (d.assignment_id) return `/${side}/assignments/${d.assignment_id}`;
  if (n.kind === "OFFER_RECEIVED") return d.offer_id ? `/worker/offers/${d.offer_id}` : "/worker/dashboard";
  if (n.kind === "APPLICATION_REJECTED" || n.kind === "APPLICATION_EXPIRED") return "/worker/applications";
  if (n.kind === "APPLICATION_RECEIVED" && d.job_id) return `/hire/jobs/${d.job_id}/candidates`;
  if (side === "hire" && d.job_id) return `/hire/jobs/${d.job_id}`;
  return null;
}
