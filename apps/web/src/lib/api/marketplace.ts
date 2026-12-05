/**
 * Calls for the MVP marketplace screens (worker profile, jobs, dispatch, offers, assignments,
 * reviews, notifications). Thin wrappers over apiFetch; shapes follow the FastAPI responses.
 *
 * shortcut: types are hand-written and loose (Record<string, any>); regenerate
 * src/lib/api/schema.d.ts with `npm run gen:api` and switch to it when the screens are redesigned.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { env } from "@/lib/env";
import { sessionStore } from "@/lib/auth/session-store";
import { apiFetch } from "./client";
import { ApiError } from "./errors";

export type Row = Record<string, any>;
type Items = { items: Row[] };

export const api = {
  trades: () => apiFetch<Items>("/catalog/trades"),
  skills: (trade: string) => apiFetch<Items>(`/catalog/skills?trade=${encodeURIComponent(trade)}`),
  localities: () => apiFetch<Items>("/catalog/localities?limit=50"),

  workerProfile: () => apiFetch<Row>("/worker/profile"),
  saveWorkerProfile: (body: Row) => apiFetch<Row>("/worker/profile", { method: "PUT", body }),
  publishProfile: (publish: boolean) =>
    apiFetch<Row>(`/worker/profile/${publish ? "publish" : "pause"}`, { method: "POST" }),
  setAvailability: (available_now: boolean) =>
    apiFetch<Row>("/worker/availability", { method: "PUT", body: { available_now } }),

  createJob: (body: Row) => apiFetch<Row>("/jobs", { method: "POST", body }),
  publishJob: (id: string) => apiFetch<Row>(`/jobs/${id}/publish`, { method: "POST" }),
  cancelJob: (id: string) => apiFetch<Row>(`/jobs/${id}/cancel`, { method: "POST", body: {} }),
  myJobs: () => apiFetch<Items>("/jobs?view=mine"),
  jobFeed: () => apiFetch<Items>("/jobs?view=feed"),
  job: (id: string) => apiFetch<Row>(`/jobs/${id}`),
  dispatch: (id: string) => apiFetch<Row>(`/jobs/${id}/dispatch`),
  candidates: (positionId: string) => apiFetch<Items>(`/positions/${positionId}/candidates`),
  sendOffer: (positionId: string, worker_user_id: string) =>
    apiFetch<Row>(`/positions/${positionId}/offers`, { method: "POST", body: { worker_user_id } }),
  applications: (jobId: string) => apiFetch<Items>(`/jobs/${jobId}/applications`),
  selectApplication: (id: string) => apiFetch<Row>(`/applications/${id}/select`, { method: "POST" }),
  apply: (positionId: string) =>
    apiFetch<Row>(`/positions/${positionId}/applications`, { method: "POST", body: {} }),

  offers: () => apiFetch<Items>("/offers"),
  respondOffer: (id: string, accept: boolean) =>
    apiFetch<Row>(`/offers/${id}/${accept ? "accept" : "decline"}`, { method: "POST" }),

  assignments: () => apiFetch<Items>("/assignments"),
  assignment: (id: string) => apiFetch<Row>(`/assignments/${id}`),
  moveAssignment: (id: string, action: "start" | "complete" | "cancel", startCode?: string) =>
    apiFetch<Row>(`/assignments/${id}/${action}`, {
      method: "POST",
      body: action === "cancel" ? {} : action === "start" ? { start_code: startCode } : undefined,
    }),
  review: (id: string, overall_score: number, comment: string) =>
    apiFetch<Row>(`/assignments/${id}/review`, { method: "PUT", body: { overall_score, comment: comment || null } }),

  notifications: () => apiFetch<Items>("/notifications"),
  readAll: () => apiFetch<void>("/notifications/read-all", { method: "POST" }),

  demandProfile: () => apiFetch<Row>("/demand/profile"),
  saveDemandProfile: (body: Row) => apiFetch<Row>("/demand/profile", { method: "PUT", body }),

  consents: () => apiFetch<{ items: Row[]; pending: string[] }>("/privacy/consents"),
  grantConsent: (purpose: string) =>
    apiFetch<{ items: Row[]; pending: string[] }>("/privacy/consents", { method: "POST", body: { purpose } }),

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
  audit: () => apiFetch<Items>("/admin/audit"),
  roles: () => apiFetch<Items>("/admin/roles"),
  grantRole: (user_id: string, role: string, reason: string) =>
    apiFetch<Row>("/admin/roles", { method: "POST", body: { user_id, role, reason } }),
  revokeRole: (id: string, reason: string) =>
    apiFetch<Row>(`/admin/roles/${id}/revoke`, { method: "POST", body: { reason } }),
};

/** Upload one picture (multipart). apiFetch only sends JSON, so this one call uses fetch directly. */
export async function uploadPhoto(file: File, kind: "PROFILE_PHOTO" | "PORTFOLIO" | "JOB_PHOTO"): Promise<Row> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  const token = sessionStore.get()?.accessToken;
  const res = await fetch(`${env.NEXT_PUBLIC_API_BASE}/media`, {
    method: "POST",
    body: form,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
  });
  if (!res.ok) throw await ApiError.fromResponse(res);
  return res.json();
}
