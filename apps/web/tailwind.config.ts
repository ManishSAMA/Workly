/**
 * Design tokens for Tailwind (Folder Structure §9.1, SAD §12.9).
 *
 * Colours are CSS variables defined in src/styles/globals.css, so a theme change is one
 * place. Breakpoints are Tailwind's defaults, which SAD §12.9 is written against:
 *   base <640 bottom tabs · sm ≥640 · md ≥768 side rail · lg ≥1024 full sidebar · xl ≥1280 max width.
 * Motion timings do NOT live here; they live in src/components/motion/tokens.ts.
 */
import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--color-bg) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        border: "rgb(var(--color-border) / <alpha-value>)",
        fg: "rgb(var(--color-fg) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        brand: {
          DEFAULT: "rgb(var(--color-brand) / <alpha-value>)",
          fg: "rgb(var(--color-brand-fg) / <alpha-value>)",
          soft: "rgb(var(--color-brand-soft) / <alpha-value>)",
        },
        success: "rgb(var(--color-success) / <alpha-value>)",
        warning: "rgb(var(--color-warning) / <alpha-value>)",
        danger: "rgb(var(--color-danger) / <alpha-value>)",
      },
      borderRadius: { card: "1rem", pill: "9999px" },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px rgb(0 0 0 / 0.06)",
        lift: "0 8px 30px rgb(0 0 0 / 0.12)",
      },
      spacing: { touch: "2.75rem" }, // 44 px minimum touch target (SAD §12.9)
      maxWidth: { content: "1200px" },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      keyframes: {
        // Instant-dispatch radar rings (SAD §12.10): CSS, not JS, so it is cheap on low-end phones.
        radar: { "0%": { transform: "scale(0.4)", opacity: "0.7" }, "100%": { transform: "scale(2.4)", opacity: "0" } },
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
      },
      animation: {
        radar: "radar 2s cubic-bezier(0.2, 0, 0, 1) infinite",
        shimmer: "shimmer 1.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
