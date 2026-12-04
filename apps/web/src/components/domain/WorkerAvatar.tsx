/**
 * A worker's face: their own uploaded photo when they have one (photo_url), otherwise their
 * initials in a ruled tile. Never a drawn stand-in face: a placeholder must not pass for a person.
 */
import { cn } from "@/lib/utils";

export function WorkerAvatar({ name, url, className }: { name?: string | null; url?: string | null; className?: string }) {
  const initials = (name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed Supabase URL; next/image would proxy and cache it
    <img src={url} alt="" className={cn("h-[4.5rem] w-[4.5rem] rounded-control border border-fg object-cover", className)} />
  ) : (
    <span aria-hidden="true" className={cn("grid h-[4.5rem] w-[4.5rem] place-items-center rounded-control border border-fg bg-surface-2 font-mono text-xl font-bold", className)}>
      {initials || "?"}
    </span>
  );
}
