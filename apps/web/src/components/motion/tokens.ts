/**
 * Motion tokens (SAD §12.10). The ONLY place animation numbers live.
 * Components import these instead of writing durations or curves inline,
 * so the whole app's feel can be tuned in one file.
 */

/** Durations in seconds (Motion uses seconds). */
export const duration = {
  /** 150 ms: hover, press, toggles. */
  fast: 0.15,
  /** 220 ms: enter/exit of cards, dialogs, toasts. */
  base: 0.22,
  /** 350 ms: page transitions, score bars. */
  slow: 0.35,
} as const;

/** Cubic-bezier curves. */
export const ease = {
  /** Most transitions. */
  standard: [0.2, 0, 0, 1] as [number, number, number, number],
  /** Confirmations and success states. */
  emphasized: [0.3, 0, 0, 1] as [number, number, number, number],
};

/** Springs for layout shifts and re-ordering. */
export const spring = {
  gentle: { type: "spring", stiffness: 300, damping: 30 } as const,
  /** M3 Expressive "spatial" spring: a small overshoot for indicators and selections. */
  bouncy: { type: "spring", stiffness: 500, damping: 26 } as const,
};

/** List entrances: 40 ms between items, and at most 8 items animate (the rest appear at once). */
export const stagger = {
  each: 0.04,
  maxAnimated: 8,
} as const;

/** Small distances used by enter animations, in px. */
export const distance = {
  pageRise: 8,
  cardRise: 12,
  tooltipRise: 4,
} as const;
