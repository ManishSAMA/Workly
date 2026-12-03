/** Card: a surface with rounded corners and a soft shadow. */
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border border-border bg-surface p-5 shadow-card", className)} {...props} />;
}
