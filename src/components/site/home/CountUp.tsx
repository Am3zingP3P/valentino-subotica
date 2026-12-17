"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/components/motion/intro";
import { intlTag } from "./format";

/** Number → HTML with the decimal/group separator in its own span (mono separators are a full cell wide). */
function toHtml(f: Intl.NumberFormat, n: number) {
  return f
    .formatToParts(n)
    .map((p) => (p.type === "decimal" || p.type === "group" ? `<span data-sep>${p.value}</span>` : p.value))
    .join("");
}

/**
 * Mono stat that counts up once as it scrolls into view (~1.5 s tween, not scrubbed: a visitor who stops
 * scrolling never sees a wrong in-between figure such as a lower rating). Server HTML carries the final
 * value: no JS or reduced motion → static; already on screen at load → static. Decorative: pair it with an
 * sr-only text holding the real figure.
 */
export function CountUp({
  value,
  decimals = 0,
  locale,
  className,
}: {
  value: number;
  decimals?: number;
  locale: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const f = new Intl.NumberFormat(intlTag(locale), { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const html = toHtml(f, value);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const fmt = new Intl.NumberFormat(intlTag(locale), {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    const final = toHtml(fmt, value);
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    el.innerHTML = toHtml(fmt, 0);
    let raf = 0;
    const DURATION = 1500;
    const step = Math.pow(10, -decimals);
    const ease = (p: number) => 1 - Math.pow(1 - p, 4);
    const play = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / DURATION);
        el.innerHTML = toHtml(fmt, Math.round((value * ease(p)) / step) * step);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.innerHTML = final;
    };
  }, [value, decimals, locale]);

  // the invisible final figure reserves the width, so the suffix never moves while counting
  return (
    <span className={className} aria-hidden="true" style={{ display: "inline-grid", whiteSpace: "nowrap" }}>
      <span style={{ gridArea: "1 / 1", visibility: "hidden" }} dangerouslySetInnerHTML={{ __html: html }} />
      <span ref={ref} style={{ gridArea: "1 / 1" }} dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}
