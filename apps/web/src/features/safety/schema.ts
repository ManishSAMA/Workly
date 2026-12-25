/** What can be reported and why. The codes match app/modules/safety/schemas.py. */
export type ReportTarget = "USER" | "JOB" | "ASSIGNMENT" | "REVIEW" | "REVIEW_RESPONSE";

export const REPORT_CATEGORIES = [
  "NON_PAYMENT", "NO_SHOW", "COMPLETION_DISPUTE", "FAKE_JOB", "FRAUD", "HARASSMENT", "UNSAFE_CONDITIONS",
  "MISCONDUCT", "DISCRIMINATION", "INAPPROPRIATE_CONTENT", "PRIVACY", "OTHER",
] as const;

/** Badge colour of a report status, for the reporter and for moderators. */
export const REPORT_TONE: Record<string, "warning" | "success" | "neutral"> = {
  OPEN: "warning", ASSIGNED: "warning", AWAITING_INFO: "warning", RESOLVED: "success", DISMISSED: "neutral",
};
