/** Small deterministic PRNG so the generated SVG artwork is identical on every load. */
export function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface NewYearInfo {
  /** The year being celebrated. */
  year: number;
  /** True once that year has begun. */
  arrived: boolean;
  /** Local midnight, 1 January of `year` (ms). */
  target: number;
}

/**
 * During January we celebrate the year that just began.
 * For the rest of the year we look ahead and count down to the next one.
 */
export function getNewYear(now = new Date()): NewYearInfo {
  const y = now.getFullYear();
  if (now.getMonth() === 0) {
    return { year: y, arrived: true, target: new Date(y, 0, 1).getTime() };
  }
  return { year: y + 1, arrived: false, target: new Date(y + 1, 0, 1).getTime() };
}

/** Optional recipient from a shared link: ?to=Name */
export function readRecipient(): string {
  try {
    const raw = new URLSearchParams(window.location.search).get("to") ?? "";
    return raw.replace(/\s+/g, " ").trim().slice(0, 28);
  } catch {
    return "";
  }
}

export const YEAR_VIEW = { w: 880, h: 250, baseline: 228, font: 300 } as const;
export const DISPLAY_STACK = '"Bodoni Moda", Didot, "Bodoni MT", Georgia, serif';
