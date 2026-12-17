"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./intro";

type SpringOpts = { stiffness?: number; damping?: number; mass?: number; precision?: number };

/**
 * A tiny critically-damped-ish spring (semi-implicit Euler on rAF). For hovers and magnetic buttons.
 *   const s = createSpring((v) => (el.style.transform = `translateX(${v}px)`)); s.set(12); … s.destroy();
 */
export function createSpring(onUpdate: (value: number) => void, opts: SpringOpts = {}) {
  const { stiffness = 170, damping = 18, mass = 1, precision = 0.01 } = opts;
  let value = 0;
  let velocity = 0;
  let target = 0;
  let raf = 0;
  let last = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.064, (now - last) / 1000 || 0.016);
    last = now;
    const force = -stiffness * (value - target) - damping * velocity;
    velocity += (force / mass) * dt;
    value += velocity * dt;
    if (Math.abs(velocity) < precision && Math.abs(value - target) < precision) {
      value = target;
      velocity = 0;
      onUpdate(value);
      raf = 0;
      return;
    }
    onUpdate(value);
    raf = requestAnimationFrame(loop);
  };
  return {
    get value() {
      return value;
    },
    set(next: number) {
      target = next;
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    },
    jump(next: number) {
      target = value = next;
      velocity = 0;
      onUpdate(value);
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

/**
 * Magnetic hover: the child drifts toward the pointer (fine pointers only, off under reduced motion).
 * Wrap a button or link: <Magnetic><LinkButton … /></Magnetic>
 */
export function Magnetic({
  children,
  strength = 0.25,
  className,
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let x = 0;
    let y = 0;
    const apply = () => (el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`);
    const sx = createSpring((v) => ((x = v), apply()), { stiffness: 220, damping: 16 });
    const sy = createSpring((v) => ((y = v), apply()), { stiffness: 220, damping: 16 });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      sx.set((e.clientX - (r.left + r.width / 2)) * strength);
      sy.set((e.clientY - (r.top + r.height / 2)) * strength);
    };
    const leave = () => {
      sx.set(0);
      sy.set(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      sx.destroy();
      sy.destroy();
    };
  }, [strength]);
  return (
    <span ref={ref} className={["inline-flex will-change-transform", className].filter(Boolean).join(" ")}>
      {children}
    </span>
  );
}
