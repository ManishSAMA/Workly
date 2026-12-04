/**
 * Small status tag (Workshop Craft): monospace capitals in a ruled box, like a label on a tool.
 * `tone` picks the colour; the text always carries the meaning.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "border-border text-fg",
  brand: "border-fg text-fg",
  /** Marigold fill: instant, urgent and value highlights only. */
  accent: "border-fg bg-accent text-accent-fg",
  success: "border-success text-success",
  warning: "border-warning text-warning",
  danger: "border-danger text-danger",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={cn("spec", tones[tone])}>{children}</span>;
}
