"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";
import { CALM_PATH, prefersReducedMotion } from "./intro";

type Api = { lenis: Lenis | null; stop: () => void; start: () => void };

let current: Lenis | null = null;
let stopCount = 0;

/** Plain functions for non-React code (dialogs, the loader). Calls nest: every stop needs a start. */
export function stopSmoothScroll() {
  stopCount++;
  current?.stop();
}
export function startSmoothScroll() {
  stopCount = Math.max(0, stopCount - 1);
  if (stopCount === 0) current?.start();
}

const Ctx = createContext<Api>({ lenis: null, stop: stopSmoothScroll, start: startSmoothScroll });

/** `const { lenis, stop, start } = useSmoothScroll()` — lenis is null on calm routes / reduced motion. */
export function useSmoothScroll() {
  return useContext(Ctx);
}

/**
 * Lenis smooth wheel scrolling, driven by the GSAP ticker and synced with ScrollTrigger.
 * Off on booking/admin routes and under prefers-reduced-motion (native scroll).
 * Lenis and GSAP are imported dynamically so they stay out of the first chunk.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const pathname = usePathname() ?? "";
  const calm = CALM_PATH.test(pathname);

  useEffect(() => {
    if (calm || prefersReducedMotion()) return;
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const [{ default: LenisCtor }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (disposed) return;
      gsap.registerPlugin(ScrollTrigger);
      const l = new LenisCtor({ smoothWheel: true, autoRaf: false, anchors: { offset: -80 } });
      const tick = (time: number) => l.raf(time * 1000);
      l.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      current = l;
      if (stopCount > 0) l.stop();
      setLenis(l);
      cleanup = () => {
        gsap.ticker.remove(tick);
        l.destroy();
        if (current === l) current = null;
      };
    })();
    return () => {
      disposed = true;
      cleanup();
      setLenis(null);
    };
  }, [calm]);

  // client navigations: re-measure the new page and sync Lenis with the native position Next.js set
  useEffect(() => {
    const l = current;
    if (!l) return;
    l.resize();
    l.scrollTo(window.scrollY, { immediate: true, force: true });
  }, [pathname]);

  const api = useMemo<Api>(() => ({ lenis, stop: stopSmoothScroll, start: startSmoothScroll }), [lenis]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
