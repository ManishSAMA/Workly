/**
 * Every marketplace and admin call the screens make. Thin wrappers over apiFetch; shapes follow the FastAPI responses.
 *
 * Rows are loose on purpose (Record<string, any>): the API answers with plain dicts, so the OpenAPI
 * file has no response types to generate from. Request bodies are checked by the server (422).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { shrinkImage } from "@/lib/image";
import { apiFetch } from "./client";

export type Row = Record<string, any>;
export type Items = { items: Row[] };
export type Page = Items & { has_more: boolean };

const post = (path: string, body?: unknown) => apiFetch<Row>(path, { method: "POST", body });

/** "?a=1&b=2" from the entries that have a value. */
function query(params: Record<string, string | number | boolean | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== "" && v != null && v !== false) q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

export const api = {
  trades: () => apiFetch<Items>("/catalog/trades"),
  skills: (trade: string) => apiFetch<Items>(`/catalog/skills?trade=${encodeURIComponent(trade)}`),
  localities: () => apiFetch<Items>("/catalog/localities?limit=50"),

  workerProfile: () => apiFetch<Row>("/worker/profile"),
  saveWorkerProfile: (body: Row) => apiFetch<Row>("/worker/profile", { method: "PUT", body }),
  publishProfile: (publish: boolean) =>
    apiFetch<Row>(`/worker/profile/${publish ? "publish" : "pause"}`, { method: "POST" }),
  setAvailability: (available_now: boolean, extra: { hours?: number; weekly_schedule?: Row; status_note?: string | null } = {}) =>
    apiFetch<Row>("/worker/availability", { method: "PUT", body: { available_now, ...extra } }),
  addPortfolio: (body: { media_id: string; caption: string | null }) => post("/worker/portfolio", body),
  deletePortfolio: (id: string) => apiFetch<void>(`/worker/portfolio/${id}`, { method: "DELETE" }),
  addWorkHistory: (body: Row) => post("/worker/work-history", body),
  deleteWorkHistory: (id: string) => apiFetch<void>(`/worker/work-history/${id}`, { method: "DELETE" }),

  searchWorkers: (filters: Record<string, string | number | boolean | null | undefined>) =>
    apiFetch<Page>(`/workers${query(filters)}`),
  worker: (userId: string) => apiFetch<Row>(`/workers/${userId}`),
  reviewsOf: (userId: string) => apiFetch<Items>(`/users/${userId}/reviews`),

  createJob: (body: Row) => apiFetch<Row>("/jobs", { method: "POST", body }),
  publishJob: (id: string) => apiFetch<Row>(`/jobs/${id}/publish`, { method: "POST" }),
  cancelJob: (id: string) => apiFetch<Row>(`/jobs/${id}/cancel`, { method: "POST", body: {} }),
  repostJob: (id: string) => post(`/jobs/${id}/repost`),
  myJobs: () => apiFetch<Items>("/jobs?view=mine"),
  jobFeed: () => apiFetch<Items>("/jobs?view=feed"),
  job: (id: string) => apiFetch<Row>(`/jobs/${id}`),
  dispatch: (id: string) => apiFetch<Row>(`/jobs/${id}/dispatch`),
  candidates: (positionId: string) => apiFetch<Items>(`/positions/${positionId}/candidates`),
  sendOffer: (positionId: string, worker_user_id: string) =>
    apiFetch<Row>(`/positions/${positionId}/offers`, { method: "POST", body: { worker_user_id } }),
  applications: (jobId: string) => apiFetch<Items>(`/jobs/${jobId}/applications`),
  selectApplication: (id: string) => apiFetch<Row>(`/applications/${id}/select`, { method: "POST" }),
  rejectApplication: (id: string) => post(`/applications/${id}/reject`),
  apply: (positionId: string, message?: string) =>
    post(`/positions/${positionId}/applications`, message ? { message } : {}),
  myApplications: () => apiFetch<Items>("/applications"),
  withdrawApplication: (id: string) => post(`/applications/${id}/withdraw`),

  offers: () => apiFetch<Items>("/offers"),
  offer: (id: string) => apiFetch<Row>(`/offers/${id}`),
  respondOffer: (id: string, accept: boolean) =>
    apiFetch<Row>(`/offers/${id}/${accept ? "accept" : "decline"}`, { method: "POST" }),

  assignments: () => apiFetch<Items>("/assignments"),
  assignment: (id: string) => apiFetch<Row>(`/assignments/${id}`),
  moveAssignment: (id: string, action: "start" | "complete" | "cancel", startCode?: string) =>
    apiFetch<Row>(`/assignments/${id}/${action}`, {
      method: "POST",
      body: action === "cancel" ? {} : action === "start" ? { start_code: startCode } : undefined,
    }),
  /** The worker hands the work in: a photo of it, a note, and "I was paid". */
  submitWork: (id: string, body: { after_photo_media_id: string; completion_note: string; payment_received_confirmed: boolean }) =>
    post(`/assignments/${id}/completion`, body),
  /** The hirer agrees that the handed-in work is done. */
  confirmWork: (id: string) => post(`/assignments/${id}/completion`),
  review: (id: string, overall_score: number, comment: string) =>
    apiFetch<Row>(`/assignments/${id}/review`, { method: "PUT", body: { overall_score, comment: comment || null } }),

  myReviews: () => apiFetch<{ to_write: Row[]; received: Row[]; given: Row[] }>("/me/reviews"),
  respondReview: (id: string, body: string) => post(`/reviews/${id}/response`, { body }),

  blocks: () => apiFetch<Items>("/blocks"),
  block: (user_id: string) => apiFetch<void>("/blocks", { method: "POST", body: { user_id } }),
  unblock: (user_id: string) => apiFetch<void>(`/blocks/${user_id}`, { method: "DELETE" }),
  reports: () => apiFetch<Items>("/reports"),
  report: (id: string) => apiFetch<Row>(`/reports/${id}`),
  createReport: (body: { target_type: string; target_id: string; category: string; description: string }) => post("/reports", body),

  notifications: (before?: string) => apiFetch<Page>(`/notifications${query({ before })}`),
  unreadCount: () => apiFetch<{ count: number }>("/notifications/unread-count"),
  notificationPrefs: () => apiFetch<{ groups: Record<string, boolean> }>("/notifications/preferences"),
  saveNotificationPrefs: (groups: Record<string, boolean>) =>
    apiFetch<{ groups: Record<string, boolean> }>("/notifications/preferences", { method: "PUT", body: { groups } }),
  readAll: () => apiFetch<void>("/notifications/read-all", { method: "POST" }),

  demandProfile: () => apiFetch<Row>("/demand/profile"),
  saveDemandProfile: (body: Row) => apiFetch<Row>("/demand/profile", { method: "PUT", body }),

  consents: () => apiFetch<{ items: Row[]; pending: string[] }>("/privacy/consents"),
  grantConsent: (purpose: string) =>
    apiFetch<{ items: Row[]; pending: string[] }>("/privacy/consents", { method: "POST", body: { purpose } }),

  setConsent: (purpose: string, on: boolean) => post("/privacy/consents", { purpose, action: on ? "GRANT" : "WITHDRAW" }),
  exportData: () => apiFetch<Row>("/privacy/export"),
  requestDeletion: () => apiFetch<{ scheduled_for: string }>("/me/deletion-request", { method: "POST" }),
  cancelDeletion: () => apiFetch<void>("/me/deletion-request", { method: "DELETE" }),
  me: () => apiFetch<Row>("/me"),

  verifications: () => apiFetch<Items>("/me/verifications"),
  startVerification: (kind: string, note: string) =>
    apiFetch<Row>(`/verification/${kind}/start`, { method: "POST", body: { consent: true, note: note || null } }),
};

/** Admin console calls (API §22). Every write needs a reason; the server writes the audit log. */
export const adminApi = {
  me: () => apiFetch<{ user_id: string; roles: string[] }>("/admin/me"),
  overview: () => apiFetch<Row>("/admin/metrics/overview"),
  users: (q: string, status: string) =>
    apiFetch<Items>(`/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) })}`),
  user: (id: string) => apiFetch<Row>(`/admin/users/${id}`),
  setSuspended: (id: string, suspend: boolean, reason: string) =>
    apiFetch<Row>(`/admin/users/${id}/${suspend ? "suspend" : "reinstate"}`, { method: "POST", body: { reason } }),
  verificationQueue: (status: string) => apiFetch<Items>(`/admin/verification?status=${status}`),
  decide: (id: string, decision: "VERIFIED" | "REJECTED", reason: string) =>
    apiFetch<Row>(`/admin/verification/${id}/decide`, { method: "POST", body: { decision, reason } }),
  jobs: (status: string) => apiFetch<Items>(`/admin/jobs${status ? `?status=${status}` : ""}`),
  job: (id: string) => apiFetch<Row>(`/admin/jobs/${id}`),
  trends: (days: number) => apiFetch<{ days: Row[]; funnel: Row; trades: Row[] }>(`/admin/metrics/trends?days=${days}`),
  reports: (status: "OPEN" | "CLOSED") => apiFetch<Items>(`/admin/reports?status=${status}`),
  report: (id: string) => apiFetch<Row>(`/admin/reports/${id}`),
  assignReport: (id: string) => post(`/admin/reports/${id}/assign`),
  addReportNote: (id: string, body: string) => post(`/admin/reports/${id}/notes`, { body }),
  resolveReport: (id: string, outcome: string, reason: string) => post(`/admin/reports/${id}/resolve`, { outcome, reason }),
  reviews: (status: string, max_score: string) => apiFetch<Items>(`/admin/reviews${query({ status, max_score })}`),
  moderateReview: (id: string, visible: boolean, reason: string) => post(`/admin/reviews/${id}/moderate`, { visible, reason }),
  system: () => apiFetch<Row>("/admin/system"),
  retryJob: (id: string) => post(`/admin/system/jobs/${id}/retry`),
  matchConfig: () => apiFetch<Row>("/admin/match-config"),
  audit: () => apiFetch<Items>("/admin/audit"),
  roles: () => apiFetch<Items>("/admin/roles"),
  grantRole: (user_id: string, role: string, reason: string) =>
    apiFetch<Row>("/admin/roles", { method: "POST", body: { user_id, role, reason } }),
  revokeRole: (id: string, reason: string) =>
    apiFetch<Row>(`/admin/roles/${id}/revoke`, { method: "POST", body: { reason } }),
};

export type PhotoKind = "PROFILE_PHOTO" | "PORTFOLIO" | "JOB_PHOTO";

/** Make one picture smaller and upload it. Answers { media_id, url }. */
export async function uploadPhoto(file: File, kind: PhotoKind): Promise<Row> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", await shrinkImage(file));
  return apiFetch<Row>("/media", { method: "POST", body: form });
}
