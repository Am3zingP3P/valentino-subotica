/** Pure timing helpers for the ArchPassage text beats (unit-tested). */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Opacity and vertical offset (px) of beat `i` of `n` at scroll progress `p` (0–1).
 * Beats never overlap: the outgoing one fades over [b − f, b], the incoming one over [b, b + f],
 * where b = i / n. The first beat is visible from 0, the last one stays until 1.
 */
export function beatState(i: number, n: number, p: number, f = 0.06) {
  const start = i / n;
  const end = (i + 1) / n;
  const fadeIn = i === 0 ? 1 : smooth(start, start + f, p);
  const fadeOut = i === n - 1 ? 1 : 1 - smooth(end - f, end, p);
  const o = Math.min(fadeIn, fadeOut);
  const dir = p < (start + end) / 2 ? 1 : -1;
  return { o, y: (1 - o) * 28 * dir };
}
