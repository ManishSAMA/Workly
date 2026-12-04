/** "08:42" for a countdown; never negative. */
export function mmss(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Under this much time left, an instant offer turns terracotta (worker card and hirer dispatch). */
export const HOT_MS = 2 * 60 * 1000;
