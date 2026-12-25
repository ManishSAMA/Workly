import { describe, expect, it } from "vitest";
import { badDays, toSchedule, toWeek } from "./schedule";

describe("weekly schedule", () => {
  it("survives a round trip and leaves days off out", () => {
    const api = { mon: [["08:00", "12:00"]], sat: [["10:00", "14:00"]] };
    expect(toSchedule(toWeek(api))).toEqual(api);
  });
  it("starts with every day off", () => {
    expect(toSchedule(toWeek(null))).toEqual({});
  });
  it("finds a day that ends before it starts", () => {
    const week = toWeek({ tue: [["18:00", "09:00"]] });
    expect(badDays(week)).toEqual(["tue"]);
  });
});
