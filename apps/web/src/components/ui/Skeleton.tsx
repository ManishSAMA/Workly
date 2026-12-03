/** Loading placeholder with a shimmer (static grey under reduced motion, via globals.css). */
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton h-4 w-full", className)} />;
}
