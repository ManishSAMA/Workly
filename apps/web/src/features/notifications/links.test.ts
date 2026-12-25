import { describe, expect, it } from "vitest";
import { linkFor } from "./links";

describe("linkFor", () => {
  it("opens the offer, the applicants and the report", () => {
    expect(linkFor({ kind: "OFFER_RECEIVED", data: { offer_id: "o1", job_id: "j1" } }, "hire")).toBe("/worker/offers/o1");
    expect(linkFor({ kind: "APPLICATION_RECEIVED", data: { job_id: "j1" } }, "worker")).toBe("/hire/jobs/j1/candidates");
    expect(linkFor({ kind: "REPORT_RESOLVED", data: { report_id: "r1" } }, "worker")).toBe("/reports/r1");
  });
  it("sends finished work to the hirer's side and shared kinds to the current side", () => {
    expect(linkFor({ kind: "COMPLETION_PENDING", data: { assignment_id: "a1" } }, "worker")).toBe("/hire/assignments/a1");
    expect(linkFor({ kind: "ASSIGNMENT_CANCELLED", data: { assignment_id: "a1" } }, "hire")).toBe("/hire/assignments/a1");
  });
  it("has no link when there is nothing to open", () => {
    expect(linkFor({ kind: "WARNING", data: {} }, "worker")).toBeNull();
  });
});
