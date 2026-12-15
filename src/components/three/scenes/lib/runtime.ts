import { useEffect, useRef } from "react";
import { hasFinePointer } from "../../capability";

/** Frame-rate independent exponential smoothing. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export interface PointerScrollState {
  /** Pointer relative to the container centre, -1..1 (x right, y up), eases back to 0 when idle. */
  px: number;
  py: number;
  /** Pointer currently over the container (fine pointers only). */
  hover: boolean;
  /** Last pointer activity (ms, performance.now). */
  lastMove: number;
  /**
   * Scroll progress of the container through the viewport: 0 = container centred in the viewport,
   * +1 = scrolled one viewport past (moving up), -1 = one viewport before.
   */
  scroll: number;
  /** Fine pointer available (desktop). */
  fine: boolean;
}

/**
 * Tracks pointer (window-level, so the canvas can stay pointer-events: none and never blocks the
 * hero links) and scroll position for a container. Values live in a ref: no React re-renders.
 */
export function usePointerScroll(container: HTMLElement): React.RefObject<PointerScrollState> {
  const state = useRef<PointerScrollState>({
    px: 0,
    py: 0,
    hover: false,
    lastMove: 0,
    scroll: 0,
    fine: false,
  });

  useEffect(() => {
    const s = state.current;
    s.fine = hasFinePointer();
    let rect = container.getBoundingClientRect();
    let raf = 0;

    const measure = () => {
      raf = 0;
      rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      s.scroll = (vh / 2 - (rect.top + rect.height / 2)) / vh;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const onPointer = (e: PointerEvent) => {
      if (!s.fine || e.pointerType === "touch") return;
      const x = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const y = (e.clientY - rect.top) / Math.max(rect.height, 1);
      s.hover = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      // Clamp so a pointer far outside the hero only nudges the mirror.
      s.px = Math.max(-1.25, Math.min(1.25, x * 2 - 1));
      s.py = Math.max(-1.25, Math.min(1.25, -(y * 2 - 1)));
      s.lastMove = performance.now();
    };
    const onLeave = () => {
      s.hover = false;
      s.px = 0;
      s.py = 0;
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [container]);

  return state;
}
