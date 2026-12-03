import { describe, expect, it } from "vitest";
import { formatPaise, rupeesToPaise } from "./money";

describe("money", () => {
  it("formats whole rupees without decimals", () => {
    expect(formatPaise(125000)).toBe("₹1,250");
  });
  it("keeps paise when present", () => {
    expect(formatPaise(125050)).toBe("₹1,250.50");
  });
  it("converts typed rupees to integer paise", () => {
    expect(rupeesToPaise("1250.5")).toBe(125050);
    expect(rupeesToPaise("0.07")).toBe(7);
  });
  it("rejects malformed amounts", () => {
    expect(() => rupeesToPaise("12.345")).toThrow();
  });
});
