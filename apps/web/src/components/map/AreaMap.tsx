"use client";
/**
 * AreaMap: the one real map of the app, Leaflet with OpenStreetMap tiles (SAD §Maps).
 *
 * - Load it through `components/map` (next/dynamic, ssr: false): Leaflet needs `window`.
 * - Tiles come from NEXT_PUBLIC_TILE_URL and are tinted warm and muted by the
 *   `--map-tile-filter` CSS variable (globals.css), so light and dark both fit Workshop Craft.
 * - Markers are spec tags (DivIcons), not Leaflet's image pins. Labels are escaped: they can
 *   hold user names.
 * - Only snapped display points (about 500 m) reach this component; exact locations stay in the API.
 * - The map is decoration for sighted users: every screen that shows one also lists the same
 *   facts as text, so the map is aria-hidden unless it is a picker.
 */
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { env } from "@/lib/env";

export type LatLng = { lat: number; lng: number };
export type MarkerTone = "ink" | "accent" | "success" | "muted" | "you";
export type MapMarker = LatLng & { id: string; label: string; tone?: MarkerTone; /** pop-in delay; tags appear one by one */ delayMs?: number };

export type AreaMapProps = {
  center: LatLng;
  zoom?: number;
  markers?: MapMarker[];
  /** Dashed search ring around `center`, in km. */
  radiusKm?: number;
  /** Zoom so that every marker is in view. */
  fit?: boolean;
  /** Static backdrop: no drag, zoom or keyboard, so page scrolling is never captured. */
  interactive?: boolean;
  /** Shift the view so `center` sits at this fraction of the width/height (0.5 = middle). */
  focus?: { x: number; y: number };
  /** Picker mode: a draggable pin that follows taps. */
  pick?: { value: LatLng; onChange: (p: LatLng) => void; label: string };
  className?: string;
};

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const TONE: Record<MarkerTone, string> = {
  ink: "bg-surface text-fg",
  accent: "bg-accent text-accent-fg",
  success: "bg-success text-bg",
  muted: "bg-surface text-muted line-through",
  you: "bg-fg text-bg",
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function tagIcon(label: string, tone: MarkerTone, delayMs = 0) {
  return L.divIcon({
    className: "workly-tag", // reset Leaflet's white square; the span carries the look
    html: `<span class="spec num shadow-hard ${TONE[tone]}" style="animation-delay:${Math.round(delayMs)}ms">${escapeHtml(label)}</span>`,
    iconSize: undefined,
  });
}

const pinIcon = (label: string) =>
  L.divIcon({
    className: "workly-pin",
    html: `<span class="workly-pin-dot"></span><span class="spec bg-fg text-bg">${escapeHtml(label)}</span>`,
    iconSize: undefined,
  });

/** Keeps the view in step with props after the first render (MapContainer reads them only once). */
function ViewSync({ center, zoom, fit, markers, focus }: Pick<AreaMapProps, "center" | "zoom" | "fit" | "markers" | "focus">) {
  const map = useMap();
  const key = JSON.stringify([center, zoom, fit && markers?.map((m) => [m.lat, m.lng]), focus]);
  useEffect(() => {
    if (fit && markers?.length) {
      map.fitBounds(L.latLngBounds([center, ...markers].map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: 15, animate: false });
    } else {
      map.setView(center, zoom ?? map.getZoom(), { animate: false });
    }
    if (focus) {
      const size = map.getSize();
      map.panBy([size.x * (0.5 - focus.x), size.y * (0.5 - focus.y)], { animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` already covers every input
  }, [map, key]);
  return null;
}

function TapToPick({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export function AreaMap({ center, zoom = 14, markers = [], radiusKm, fit, interactive = true, focus, pick, className }: AreaMapProps) {
  const icons = useMemo(() => markers.map((m) => tagIcon(m.label, m.tone ?? "ink", m.delayMs)), [markers]);
  const pin = useMemo(() => (pick ? pinIcon(pick.label) : null), [pick?.label]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <MapContainer
      center={center}
      zoom={zoom}
      className={`workly-map isolate h-full w-full ${className ?? ""}`} // isolate: Leaflet panes use z-index 400+, keep them under page content
      zoomControl={interactive}
      dragging={interactive}
      scrollWheelZoom={false} // a page scroll must never turn into a map zoom
      doubleClickZoom={interactive}
      touchZoom={interactive}
      keyboard={interactive}
      boxZoom={false}
      attributionControl
    >
      <TileLayer url={env.NEXT_PUBLIC_TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
      <ViewSync center={center} zoom={zoom} fit={fit} markers={markers} focus={focus} />
      {radiusKm ? (
        <Circle center={center} radius={radiusKm * 1000} className="workly-radius" fill={false} interactive={false} />
      ) : null}
      {markers.map((m, i) => (
        <Marker key={m.id} position={m} icon={icons[i]} interactive={false} keyboard={false} zIndexOffset={m.tone === "you" ? 1000 : 0} />
      ))}
      {pick && pin ? (
        <>
          <TapToPick onPick={pick.onChange} />
          <Marker
            position={pick.value}
            icon={pin}
            draggable
            eventHandlers={{ dragend: (e) => pick.onChange((e.target as L.Marker).getLatLng()) }}
          />
        </>
      ) : null}
    </MapContainer>
  );
}
