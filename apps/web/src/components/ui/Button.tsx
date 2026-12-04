/**
 * Button (Workshop Craft): 48 px tall, 8 px corners, a ruled 1.5 px edge and a hard offset
 * shadow. Pressing pushes the button into its shadow (translate 2 px), like a real key.
 * Pure CSS, so it works in server components and costs nothing on low-end phones.
 * Variants: primary (ink), accent (marigold: instant and urgent actions only), tonal (tan),
 * secondary (paper, outlined), ghost, danger.
 */
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "tonal" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "border-fg bg-brand text-brand-fg shadow-hard",
  accent: "border-fg bg-accent text-accent-fg shadow-hard",
  tonal: "border-transparent bg-brand-soft text-fg hover:border-fg",
  secondary: "border-fg bg-surface text-fg shadow-hard",
  ghost: "border-transparent text-fg hover:bg-surface-2",
  danger: "border-fg bg-danger text-danger-fg shadow-hard",
};

/** The button look for a link that acts as a button (same edge, shadow and press). */
export function buttonStyles(variant: Variant = "primary", className?: string) {
  return cn(
    "inline-flex min-h-touch items-center justify-center gap-2 rounded-control border px-5 text-[0.9375rem] font-bold",
    "transition-[transform,box-shadow,background-color] duration-150 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
    "disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", block, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={buttonStyles(variant, cn(block && "w-full", className))}
      {...props}
    />
  );
});
