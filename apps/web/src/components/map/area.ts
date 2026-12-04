import type { Row } from "@/lib/api/marketplace";

/** The picker's fallback point: the chosen locality's centre (from /catalog/localities), with its name. */
export function areaOf(items: Row[] | undefined, id: string, name: (l: Row) => string) {
  const l = items?.find((x) => x.id === id);
  return l && l.lat != null && l.lng != null ? { lat: Number(l.lat), lng: Number(l.lng), name: name(l) } : null;
}
