/**
 * Where to go after sign-in. A `next` path from a guard wins (only same-site paths are
 * accepted, so the link cannot send the user to another website). Otherwise: no capability
 * yet -> admins to the admin area, others to the account page to pick one;
 * worker -> worker dashboard; hirer -> hire dashboard.
 */
import type { SessionUser } from "@/lib/auth/session-store";

export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

export function homeFor(user: SessionUser, next?: string | null): string {
  const target = safeNext(next);
  if (target) return target;
  if (user.capabilities.includes("WORKER")) return "/worker/dashboard";
  if (user.capabilities.includes("DEMAND")) return "/hire/dashboard";
  return user.is_admin ? "/admin" : "/settings/account";
}
