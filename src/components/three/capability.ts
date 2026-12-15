"use client";

import { useEffect, useState } from "react";

/**
 * Capability rules for every 3D scene (see docs/3D.md):
 *  - WebGL2 available (and not a software / "major performance caveat" context)
 *  - not prefers-reduced-motion
 *  - not Save-Data, not a 2G connection
 *  - navigator.deviceMemory >= 4 when the browser exposes it
 *
 * QA override (never used by the site): `window.__VALENTINO_3D__ = "force" | "off"` before load.
 */

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
  };
};

type Override = "force" | "off" | undefined;

function getOverride(): Override {
  if (typeof window === "undefined") return undefined;
  const v = (window as unknown as { __VALENTINO_3D__?: unknown }).__VALENTINO_3D__;
  return v === "force" || v === "off" ? v : undefined;
}

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Cheap, synchronous checks (no GPU work). Safe to call often. */
export function passesCheapChecks(): boolean {
  if (typeof window === "undefined") return false;
  const override = getOverride();
  if (override === "off") return false;
  if (override === "force") return true;
  if (window.matchMedia?.(REDUCED_MOTION_QUERY).matches) return false;
  const nav = navigator as NavigatorWithHints;
  if (nav.connection?.saveData) return false;
  if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return false;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4) return false;
  return true;
}

let webgl2Probe: boolean | undefined;

/** Creates (and immediately releases) one WebGL2 context. Cached; run it off the critical path. */
export function probeWebGL2(): boolean {
  if (webgl2Probe !== undefined) return webgl2Probe;
  if (typeof document === "undefined") return false;
  const force = getOverride() === "force";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      failIfMajorPerformanceCaveat: !force,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "default",
    });
    webgl2Probe = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2Probe = false;
  }
  return webgl2Probe;
}

/** Full capability check (cheap checks + WebGL2 probe). */
export function canRender3D(): boolean {
  return passesCheapChecks() && probeWebGL2();
}

/** Coarse pointer or narrow viewport → "mobile" tier (DPR 1.25, fewer particles). */
export function isMobileTier(): boolean {
  if (typeof window === "undefined") return false;
  return !!window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth < 768;
}

export function hasFinePointer(): boolean {
  if (typeof window === "undefined") return false;
  return !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
}

/** Runs `cb` once the page has loaded and the main thread is idle. Returns a cancel function. */
export function whenIdle(cb: () => void, timeout = 2000): () => void {
  let cancelled = false;
  let idleId: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (cancelled) return;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(() => !cancelled && cb(), { timeout });
    else timer = setTimeout(() => !cancelled && cb(), 300);
  };
  const onLoad = () => schedule();
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", onLoad, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", onLoad);
    const w = window as Window & { cancelIdleCallback?: (id: number) => void };
    if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
    if (timer) clearTimeout(timer);
  };
}

/** Subscribes to changes that can flip the capability (reduced motion, Save-Data). */
export function subscribeCapability(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia?.(REDUCED_MOTION_QUERY);
  mq?.addEventListener?.("change", onChange);
  const conn = (navigator as NavigatorWithHints).connection;
  conn?.addEventListener?.("change", onChange);
  return () => {
    mq?.removeEventListener?.("change", onChange);
    conn?.removeEventListener?.("change", onChange);
  };
}

/**
 * `true` once mounted on a device that should render 3D; `false` on the server, during hydration,
 * and whenever a rule fails. The GPU probe runs after load, when the main thread is idle.
 */
export function useCanRender3D(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let cancelIdle = () => {};
    const evaluate = () => {
      cancelIdle();
      if (!passesCheapChecks()) {
        setOk(false);
        return;
      }
      cancelIdle = whenIdle(() => setOk(probeWebGL2()));
    };
    evaluate();
    const unsubscribe = subscribeCapability(evaluate);
    return () => {
      cancelIdle();
      unsubscribe();
    };
  }, []);
  return ok;
}
