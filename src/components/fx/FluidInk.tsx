"use client";

/*
 * FluidInk — full-bleed ember fluid ink behind its parent's content (design system, motion item 5).
 *
 * The simulation engine (./fluid/engine.ts) is Pavel Dobryakov's WebGL Fluid Simulation,
 * MIT License, Copyright (c) 2017 Pavel Dobryakov — the full notice is kept in that file.
 * https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
 *
 * Gates: loads after the page is interactive (load + idle) and only once near the viewport;
 * needs WebGL2, >= 4 cores, no Save-Data and no reduced motion. Runs only while visible
 * (IntersectionObserver + tab visibility). Frame time > 20 ms for 2 s → static ember glow.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { canRunHeavyEffect, FrameBudget, passesEffectGates, subscribeCapability, whenIdle } from "../three/gates";
import styles from "./FluidInk.module.css";

export interface FluidInkProps {
  /** Extra classes on the wrapper. The wrapper fills its positioned parent (absolute, inset 0). */
  className?: string;
  /**
   * Optional decorative overlay above the ink (e.g. a scrim or a vignette). Rendered in an
   * absolutely positioned, pointer-events: none layer — put real content next to <FluidInk>, not in it.
   */
  children?: ReactNode;
  /** Radial ink scrim that darkens the centre so overlaid text stays readable. Default true. */
  scrim?: boolean;
}

type Stage = "idle" | "running" | "fallback";

function isMobile() {
  return /Mobi|Android/i.test(navigator.userAgent) || !!window.matchMedia?.("(pointer: coarse)").matches;
}

export function FluidInk({ className, children, scrim = true }: FluidInkProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let disposed = false;
    let handle: { setRunning(r: boolean): void; destroy(): void } | null = null;
    let inView = false;
    let pageVisible = document.visibilityState !== "hidden";
    let cancelIdle = () => {};
    let started = false;

    const toFallback = () => {
      handle?.destroy();
      handle = null;
      if (!disposed) setStage("fallback");
    };

    const sync = () => handle?.setRunning(inView && pageVisible);

    const start = () => {
      if (started || disposed) return;
      started = true;
      cancelIdle = whenIdle(async () => {
        if (disposed) return;
        if (!canRunHeavyEffect()) return toFallback();
        try {
          const { createFluid } = await import("./fluid/engine");
          if (disposed) return;
          handle = createFluid(canvas, {
            shading: !isMobile(),
            budget: new FrameBudget(20, 2000),
            onSlow: toFallback,
          });
          setStage("running");
          requestAnimationFrame(() => !disposed && setReady(true));
          sync();
        } catch (error) {
          if (process.env.NODE_ENV !== "production") console.warn("[FluidInk] fallback:", error);
          toFallback();
        }
      });
    };

    if (!passesEffectGates()) {
      // Reduced motion / Save-Data / weak device: static glow, no WebGL at all.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStage("fallback");
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          inView = e.isIntersecting;
          if (inView) start();
          sync();
        }
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(wrap);

    const onVisibility = () => {
      pageVisible = document.visibilityState !== "hidden";
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const unsubscribe = subscribeCapability(() => {
      if (!passesEffectGates()) toFallback();
    });

    return () => {
      disposed = true;
      cancelIdle();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
      handle?.destroy();
      handle = null;
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className={[styles.root, className].filter(Boolean).join(" ")}
      data-fluid-stage={stage}
    >
      <div className={styles.layer} aria-hidden="true">
        <div className={styles.glow} />
        {stage !== "fallback" ? (
          <canvas ref={canvasRef} className={styles.canvas} data-ready={ready ? "true" : "false"} />
        ) : null}
        {scrim ? <div className={styles.scrim} /> : null}
      </div>
      {children ? <div className={styles.overlay}>{children}</div> : null}
    </div>
  );
}

export default FluidInk;
