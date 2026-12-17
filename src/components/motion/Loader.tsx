"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { INTRO_KEY, isIntroDone, markIntroDone, subscribeIntro } from "./intro";
import { startSmoothScroll, stopSmoothScroll } from "./SmoothScroll";

/** false while the intro loader is on screen, then true. Always false on the server, true on repeat visits. */
export function useIntroReady() {
  return useSyncExternalStore(subscribeIntro, isIntroDone, () => false);
}

const COUNT_MS = 1300;
const EXIT_MS = 700;
let startedAt: number | null = null;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Intro loader (skill §Motion 1): fixed ink panel with rounded bottom, VALENTINO + address, mono counter
 * 000 → 100 over 1300 ms (easeInOutCubic), then the panel lifts (translateY -100 %, 700 ms ease-out).
 * Rendered on the server but only visible while <html data-intro="pending"> (set before paint by the
 * inline script: first visit per session, no reduced motion, not on booking). Without JS it never shows;
 * if the bundle fails, a CSS fallback lifts it after ~3.5 s.
 */
export function Loader({ address }: { address: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || isIntroDone()) return;
    const html = document.documentElement;
    if (startedAt === null) {
      // first run (React dev runs effects twice: the second run resumes the same timeline)
      startedAt = performance.now();
      el.dataset.armed = "true";
      try {
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch {}
      html.classList.add("intro-lock");
      stopSmoothScroll();
    }
    const t0 = startedAt;

    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / COUNT_MS);
      const e = easeInOutCubic(p);
      if (countRef.current) countRef.current.textContent = String(Math.round(e * 100)).padStart(3, "0");
      if (barRef.current) barRef.current.style.transform = `scaleX(${e})`;
      if (p < 1) {
        raf = requestAnimationFrame(step);
        return;
      }
      el.dataset.state = "exit";
      html.classList.remove("intro-lock");
      startSmoothScroll();
      // hero reveals start as the panel lifts
      markIntroDone();
      window.setTimeout(() => {
        el.dataset.state = "gone";
      }, EXIT_MS + 50);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={ref} className="loader" aria-hidden="true">
      <div className="loader-inner container-v">
        <p className="loader-mark">Valentino</p>
        <div className="loader-foot">
          <p className="mono loader-address">{address}</p>
          <p className="mono loader-count">
            <span ref={countRef}>000</span>
          </p>
        </div>
        <span className="loader-bar">
          <span ref={barRef} />
        </span>
      </div>
    </div>
  );
}
