"use client";

/**
 * v2 performance gates for the two heavy effects (design system, motion items 5 and 6):
 *  - no prefers-reduced-motion, no Save-Data / 2G
 *  - at least 4 logical cores (navigator.hardwareConcurrency, when exposed)
 *  - WebGL2 (probe in capability.ts, cached, run after load + idle)
 *  - load only after the page is interactive (whenIdle)
 *  - frame time > 20 ms for 2 s → swap to the fallback (FrameBudget)
 *
 * QA override (never set by the site): `window.__VALENTINO_3D__ = "force" | "off"` before the
 * effect mounts. "force" skips the core-count gate, the major-performance-caveat flag and the
 * frame budget, so headless Chromium (SwiftShader) can render the effects for screenshots.
 */

import { passesCheapChecks, probeWebGL2 } from "./capability";

export { whenIdle, subscribeCapability, REDUCED_MOTION_QUERY } from "./capability";

export function effectOverride(): "force" | "off" | undefined {
  if (typeof window === "undefined") return undefined;
  const v = (window as unknown as { __VALENTINO_3D__?: unknown }).__VALENTINO_3D__;
  return v === "force" || v === "off" ? v : undefined;
}

/** Synchronous, GPU-free checks: reduced motion, Save-Data, 2G, device memory, >= 4 cores. */
export function passesEffectGates(): boolean {
  if (!passesCheapChecks()) return false;
  if (effectOverride() === "force") return true;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
  if (typeof cores === "number" && cores > 0 && cores < 4) return false;
  return true;
}

/** Full gate including the (cached) WebGL2 probe. Call off the critical path. */
export function canRunHeavyEffect(): boolean {
  return passesEffectGates() && probeWebGL2();
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Watches frame times. `tick(ms)` once per drawn frame; returns true once the average frame time
 * has stayed above `budgetMs` for `windowMs` (after a warm-up of `warmupFrames`). Long gaps
 * (tab switch, loop resumed after being paused off screen) are ignored.
 */
export class FrameBudget {
  private sum = 0;
  private n = 0;
  private overSince = -1;
  private elapsed = 0;
  private warm: number;
  tripped = false;

  constructor(
    private budgetMs = 20,
    private windowMs = 2000,
    warmupFrames = 45,
    private disabled = effectOverride() === "force",
  ) {
    this.warm = warmupFrames;
  }

  /** Resets the measurement (e.g. after the loop was paused). */
  reset() {
    this.sum = 0;
    this.n = 0;
    this.overSince = -1;
    this.elapsed = 0;
    this.warm = Math.max(this.warm, 10);
  }

  tick(frameMs: number): boolean {
    if (this.disabled || this.tripped) return this.tripped;
    if (this.warm > 0) {
      this.warm -= 1;
      return false;
    }
    if (frameMs > 250) return false; // resumed loop / background tab
    this.sum += frameMs;
    this.n += 1;
    this.elapsed += frameMs;
    // evaluate in ~250 ms slices
    if (this.elapsed >= 250) {
      const avg = this.sum / this.n;
      this.sum = 0;
      this.n = 0;
      if (avg > this.budgetMs) {
        if (this.overSince < 0) this.overSince = 0;
        this.overSince += this.elapsed;
        if (this.overSince >= this.windowMs) this.tripped = true;
      } else {
        this.overSince = -1;
      }
      this.elapsed = 0;
    }
    return this.tripped;
  }
}
