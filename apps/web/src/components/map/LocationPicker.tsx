"use client";
/**
 * LocationPicker: where a worker is based, or where a job is. Three ways, simplest last:
 *   1. "Use my location": the browser's geolocation.
 *   2. Tap the map or drag the pin.
 *   3. Nothing: the API uses the chosen area's centre (the locality centroid).
 * `value === null` means option 3. The exact point goes to the API, which keeps it private and
 * shows others only a point snapped to about 500 m.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { AreaMap, type LatLng } from "./index";

type Props = {
  /** Centre of the chosen area; the map opens here when no pin is set. */
  area: (LatLng & { name: string }) | null;
  value: LatLng | null;
  onChange: (p: LatLng | null) => void;
};

export function LocationPicker({ area, value, onChange }: Props) {
  const t = useTranslations("location");
  const [status, setStatus] = useState<"idle" | "locating" | "failed">("idle");
  const here = value ?? area;
  const round = (p: LatLng) => ({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) });

  return (
    <div className="space-y-2">
      <div className="h-56 overflow-hidden rounded-card border border-fg md:h-64">
        {here ? (
          <AreaMap center={here} zoom={15} pick={{ value: here, onChange: (p) => onChange(round(p)), label: t("pin") }} />
        ) : (
          <div className="h-full bg-surface-2" />
        )}
      </div>
      <p className="text-sm text-muted" role="status">
        {status === "failed" ? t("failed") : value ? t("pinSet") : area ? t("pinArea", { area: area.name }) : null}
      </p>
      <p className="text-sm text-muted">{t("hint")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={status === "locating"}
          onClick={() => {
            if (!navigator.geolocation) return setStatus("failed");
            setStatus("locating");
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                setStatus("idle");
                onChange(round({ lat: pos.coords.latitude, lng: pos.coords.longitude }));
              },
              () => setStatus("failed"),
              { enableHighAccuracy: true, timeout: 10_000 },
            );
          }}
        >
          <Icon name="pin" className="h-4 w-4" />
          {status === "locating" ? t("locating") : t("useMine")}
        </Button>
        {value ? (
          <Button type="button" variant="ghost" onClick={() => onChange(null)}>
            {t("useArea")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
