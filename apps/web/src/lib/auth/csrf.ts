/**
 * Double-submit CSRF (API §4.4): POST /auth/refresh and /auth/sign-out must send the value of
 * the readable `workly_csrf` cookie back as the X-CSRF-Token header. A page on another site
 * cannot read our cookie, so it cannot forge the header.
 */
export const CSRF_COOKIE = "workly_csrf";

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

export function csrfHeaders(): Record<string, string> {
  const token = readCookie(CSRF_COOKIE);
  return token ? { "X-CSRF-Token": token } : {};
}
