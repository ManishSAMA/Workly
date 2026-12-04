"use client";
/**
 * Entry point for maps. Leaflet touches `window`, and it is ~40 KB, so it loads only on screens
 * that draw a map, after first paint. Until then a paper-coloured block holds the space.
 */
import dynamic from "next/dynamic";

export type { AreaMapProps, LatLng, MapMarker, MarkerTone } from "./AreaMap";

export const AreaMap = dynamic(() => import("./AreaMap").then((m) => m.AreaMap), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-surface-2" />,
});

/** A point `km` away from `from` on compass `bearingDeg`: for laying out sample markers. */
export function offsetPoint(from: { lat: number; lng: number }, km: number, bearingDeg: number) {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (km * Math.cos(rad)) / 111.32;
  const dLng = (km * Math.sin(rad)) / (111.32 * Math.cos((from.lat * Math.PI) / 180));
  return { lat: from.lat + dLat, lng: from.lng + dLng };
}
