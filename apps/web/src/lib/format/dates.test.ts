import { describe, expect, it } from "vitest";
import { humanize } from "@/lib/utils";
import { formatAgo, formatTimeLeft } from "./dates";

const NOW = Date.parse("2026-12-03T06:00:00Z");
const at = (min: number) => new Date(NOW + min * 60000).toISOString();

describe("time helpers", () => {
  it("counts down to an expiry", () => {
    expect(formatTimeLeft(at(8.5), NOW)).toBe("9 min");
    expect(formatTimeLeft(at(150), NOW)).toBe("3 h");
    expect(formatTimeLeft(at(-1), NOW)).toBe("expired");
  });
  it("says how long ago", () => {
    expect(formatAgo(at(0), NOW)).toBe("just now");
    expect(formatAgo(at(-12), NOW)).toBe("12 min ago");
    expect(formatAgo(at(-180), NOW)).toBe("3 h ago");
  });
  it("humanizes API codes", () => {
    expect(humanize("PARTIALLY_FILLED")).toBe("Partially filled");
    expect(humanize(null)).toBe("");
  });
});
