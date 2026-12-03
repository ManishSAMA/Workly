/** Distances are shown in bands, never exact, to protect workers' locations (API-D14). */
export function formatDistanceKm(km: number): string {
  if (km < 1) return "< 1 km";
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
