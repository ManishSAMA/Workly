/**
 * Button: the one button style. Minimum 44 px tall for touch (SAD §12.9).
 * Press feedback is a CSS scale so it works in server components too.
 */
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-brand-fg hover:bg-brand/90 shadow-card",
  secondary: "bg-surface text-fg border border-border hover:bg-bg",
  ghost: "text-fg hover:bg-border/50",
  danger: "bg-danger text-white hover:bg-danger/90",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", block, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex min-h-touch items-center justify-center gap-2 rounded-pill px-5 text-sm font-semibold",
        "transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
});
