/** Card: a paper surface with 10 px corners and a 1.5 px ruled edge; flat unless it is the focus. */
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border border-border bg-surface p-5", className)} {...props} />;
}
