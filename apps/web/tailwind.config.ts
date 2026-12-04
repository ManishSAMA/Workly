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
        surface: {
          DEFAULT: "rgb(var(--color-surface) / <alpha-value>)",
          2: "rgb(var(--color-surface-2) / <alpha-value>)",
        },
        border: "rgb(var(--color-border) / <alpha-value>)",
        fg: "rgb(var(--color-fg) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        brand: {
          DEFAULT: "rgb(var(--color-brand) / <alpha-value>)",
          fg: "rgb(var(--color-brand-fg) / <alpha-value>)",
          soft: "rgb(var(--color-brand-soft) / <alpha-value>)",
        },
        hero: {
          DEFAULT: "rgb(var(--color-hero) / <alpha-value>)",
          fg: "rgb(var(--color-hero-fg) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          fg: "rgb(var(--color-accent-fg) / <alpha-value>)",
          soft: "rgb(var(--color-accent-soft) / <alpha-value>)",
          "soft-fg": "rgb(var(--color-accent-soft-fg) / <alpha-value>)",
        },
        success: "rgb(var(--color-success) / <alpha-value>)",
        warning: "rgb(var(--color-warning) / <alpha-value>)",
        danger: {
          DEFAULT: "rgb(var(--color-danger) / <alpha-value>)",
          fg: "rgb(var(--color-danger-fg) / <alpha-value>)",
        },
      },
      // Workshop Craft shape scale: tight, tool-like corners (DESIGN.md Shapes).
      borderRadius: { control: "0.5rem", card: "0.625rem", hero: "0.625rem", pill: "9999px" },
      // Lines are 1.5 px everywhere: ruled, printed-label feel.
      borderWidth: { DEFAULT: "1.5px" },
      boxShadow: {
        // Hard offset shadows instead of blur: a label stuck on a workbench.
        hard: "3px 3px 0 rgb(var(--color-shadow))",
        "hard-lg": "6px 6px 0 rgb(var(--color-shadow))",
        card: "3px 3px 0 rgb(var(--color-shadow))",
        lift: "6px 6px 0 rgb(var(--color-shadow))",
      },
      spacing: { touch: "3rem" }, // 48 px minimum touch target (DESIGN.md)
      maxWidth: { content: "1200px" },
      fontFamily: {
        sans: ["var(--font-archivo)", "var(--font-deva)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      keyframes: {
        // Instant-dispatch radar rings (SAD §12.10): CSS, not JS, so it is cheap on low-end phones.
        radar: { "0%": { transform: "scale(0.4)", opacity: "0.7" }, "100%": { transform: "scale(2.4)", opacity: "0" } },
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
      },
      // Spring-like overshoot for shape morphs and presses (M3 Expressive "spatial" motion).
      transitionTimingFunction: { spring: "cubic-bezier(0.34, 1.45, 0.64, 1)", standard: "cubic-bezier(0.2, 0, 0, 1)" },
      animation: {
        radar: "radar 2s cubic-bezier(0.2, 0, 0, 1) infinite",
        shimmer: "shimmer 1.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
