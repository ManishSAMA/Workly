import { describe, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/session-store";
import { homeFor, safeNext } from "../redirect";

const user = (capabilities: SessionUser["capabilities"]): SessionUser => ({
  id: "u1",
  display_name: null,
  locale: "en",
  status: "ACTIVE",
  capabilities,
  is_admin: false,
  is_new: false,
  pending_consents: [],
});

describe("safeNext", () => {
  it("accepts same-site paths only", () => {
    expect(safeNext("/hire/jobs")).toBe("/hire/jobs");
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("https://evil.example")).toBeNull();
    expect(safeNext("/\\evil.example")).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
});

describe("homeFor", () => {
  it("sends new users to pick a role", () => {
    expect(homeFor(user([]))).toBe("/settings/account");
  });
  it("sends an admin without a role to the admin area", () => {
    expect(homeFor({ ...user([]), is_admin: true })).toBe("/admin");
  });
  it("prefers the worker side, then hiring", () => {
    expect(homeFor(user(["WORKER", "DEMAND"]))).toBe("/worker/dashboard");
    expect(homeFor(user(["DEMAND"]))).toBe("/hire/dashboard");
  });
  it("honours a safe next path", () => {
    expect(homeFor(user([]), "/hire/jobs/new")).toBe("/hire/jobs/new");
  });
});
