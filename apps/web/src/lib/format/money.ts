/**
 * Money is integer paise everywhere (ADR-017). Convert to rupees only for display.
 */
const formatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

/** 125000 -> "₹1,250" (no ".00" for whole rupees). */
export function formatPaise(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error("paise must be an integer");
  const rupees = paise / 100;
  return Number.isInteger(rupees)
    ? formatter.format(rupees).replace(/\.00$/, "")
    : formatter.format(rupees);
}

/** User-typed rupees ("1250.5") -> paise (125050), without floating-point drift. */
export function rupeesToPaise(input: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) throw new Error("invalid amount");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
