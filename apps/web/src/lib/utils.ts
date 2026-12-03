/** Small pure helpers used everywhere. */
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Join class names; later Tailwind classes override earlier conflicting ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** API codes as labels: "PARTIALLY_FILLED" -> "Partially filled". */
export function humanize(code: string | null | undefined): string {
  if (!code) return "";
  const s = code.replaceAll("_", " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
