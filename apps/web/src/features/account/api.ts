/**
 * Backend calls for the account feature (FS-D10). Backend module: identity (API §10.5–§10.9).
 * Every function goes through apiFetch (lib/api/client.ts), which adds auth, idempotency
 * keys and error parsing.
 */
import { apiFetch } from "@/lib/api/client";
import type { Capability } from "@/lib/auth/session-store";

/** GET /me: the owner projection of the account (includes the user's own phone). */
export type MeOut = {
  id: string;
  phone_e164: string;
  display_name: string | null;
  locale: "en" | "hi";
  status: "ACTIVE" | "DEACTIVATED" | "PENDING_DELETION";
  capabilities: Capability[];
  is_admin: boolean;
  has_worker_profile: boolean;
  has_demand_profile: boolean;
  pending_consents: string[];
  deletion_scheduled_for: string | null;
  version: number;
  created_at: string;
};

export type CapabilityOut = { me: MeOut; access_token: string; expires_in: number };

export type SessionOut = {
  id: string;
  device_label: string | null;
  created_at: string;
  last_used_at: string;
  is_current: boolean;
};

export function getMe(): Promise<MeOut> {
  return apiFetch<MeOut>("/me");
}

/** PATCH /me with optimistic concurrency: `expected_version` must be the version you read. */
export function updateMe(body: { expected_version: number; display_name?: string; locale?: "en" | "hi" }): Promise<MeOut> {
  return apiFetch<MeOut>("/me", { method: "PATCH", body });
}

/** POST /me/capabilities/{worker|demand}. Returns a fresh access token carrying the new capability. */
export function addCapability(cap: "worker" | "demand"): Promise<CapabilityOut> {
  return apiFetch<CapabilityOut>(`/me/capabilities/${cap}`, { method: "POST" });
}

export function listSessions(): Promise<{ items: SessionOut[] }> {
  return apiFetch<{ items: SessionOut[] }>("/me/sessions");
}

export function revokeSession(id: string): Promise<void> {
  return apiFetch<void>(`/me/sessions/${id}`, { method: "DELETE" });
}
