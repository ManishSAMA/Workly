/** Dates arrive in UTC from the API and are always displayed in Asia/Kolkata (DB §4.1). */
export function formatDateTime(iso: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(iso),
  );
}

/** Short time until `iso` from `now`: "9 min", "2 h", or "expired". */
export function formatTimeLeft(iso: string, now: number): string {
  const min = Math.ceil((new Date(iso).getTime() - now) / 60000);
  if (min <= 0) return "expired";
  if (min < 60) return `${min} min`;
  return `${Math.round(min / 60)} h`;
}

/** Short time since `iso`: "just now", "12 min ago", "3 h ago", else the date. */
export function formatAgo(iso: string, now: number = Date.now()): string {
  const min = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return formatDateTime(iso);
}
