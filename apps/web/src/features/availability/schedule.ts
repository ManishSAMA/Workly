/** The weekly schedule the API stores: { mon: [["09:00","18:00"]], ... } in Indian time. */
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export type DayPlan = { on: boolean; from: string; to: string };
export type Week = Record<Day, DayPlan>;

const FREE: DayPlan = { on: false, from: "09:00", to: "18:00" };

/** API value -> form. The form edits one block of hours a day, which is the first one stored. */
export function toWeek(schedule: Record<string, string[][]> | null | undefined): Week {
  return Object.fromEntries(DAYS.map((d) => {
    const [from, to] = schedule?.[d]?.[0] ?? [];
    return [d, from && to ? { on: true, from, to } : FREE];
  })) as Week;
}

/** Form -> API value. Days off are left out. */
export function toSchedule(week: Week): Record<string, string[][]> {
  return Object.fromEntries(DAYS.filter((d) => week[d].on).map((d) => [d, [[week[d].from, week[d].to]]]));
}

/** Days whose end is not after their start. */
export const badDays = (week: Week): Day[] => DAYS.filter((d) => week[d].on && week[d].to <= week[d].from);
