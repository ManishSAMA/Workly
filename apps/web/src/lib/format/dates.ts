/** Dates arrive in UTC from the API and are always displayed in Asia/Kolkata (DB §4.1). */
export function formatDateTime(iso: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(iso),
  );
}
