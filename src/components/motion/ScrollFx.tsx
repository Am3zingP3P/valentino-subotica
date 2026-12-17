"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CALM_PATH, isPageCovered, prefersReducedMotion, subscribePageLift } from "./intro";

/**
 * Scroll-linked section transitions for the marketing pages, applied by markup convention so server
 * components need no client wrappers:
 *
 * - Photo unveil: every `.reveal-unveil` (inside <Photo>) and every `.arch-frame-mask > .liquid` clips in from
 *   the bottom while settling from scale 1.12 to 1, once, when it enters (IntersectionObserver + CSS
 *   transitions in motion.css). Elements already on screen at first load are left alone (no LCP delay); after
 *   a page-curtain navigation they unveil as the curtain lifts.
 * - Parallax: `[data-parallax]` frames move their image ±min(40px, 8 % of the frame) across the viewport.
 * - Settle: `[data-settle]` panels (dark → cream boundaries) scale 0.94 → 1 as their top enters.
 *   Both use GSAP ScrollTrigger (already loaded by SmoothScroll; dynamic import keeps it out of first JS).
 *
 * Without JS, under reduced motion and on booking/admin nothing is touched, so everything stays visible.
 */
export function ScrollFx() {
  const pathname = usePathname() ?? "";

  useEffect(() => {
    if (CALM_PATH.test(pathname) || prefersReducedMotion()) return;
    let disposed = false;
    let killGsap = () => {};
    const covered = isPageCovered();

    // ── unveil ──
    // arch frames unveil as a whole; plain photos unveil their image layer
    const targets = Array.from(
      document.querySelectorAll<HTMLElement>("main .reveal-unveil, main .arch-frame-mask > *"),
    ).filter((el) => !el.dataset.unveil && !(el.matches(".reveal-unveil") && el.closest(".arch-frame-mask")));
    const timers: number[] = [];
    const show = (el: HTMLElement, delay: number) => {
      el.style.setProperty("--uv-delay", `${delay}ms`);
      el.dataset.unveil = "in";
      // hand the element back to its own styles (hover zooms etc.) once the unveil has played
      timers.push(
        window.setTimeout(() => {
          el.dataset.unveil = "done";
          el.style.removeProperty("--uv-delay");
        }, 1600 + delay),
      );
    };
    const vh = window.innerHeight;
    const pending: HTMLElement[] = [];
    // observe the (unclipped) parent: Chromium's IntersectionObserver honours the target's own clip-path,
    // so a fully clipped element would never report as intersecting
    const watch = new Map<Element, HTMLElement>();
    let batch = 0;
    const io = new IntersectionObserver(
      (entries) => {
        batch = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = watch.get(e.target);
          if (!el) continue;
          show(el, Math.min(batch, 4) * 90);
          batch++;
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.12 },
    );
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      // under the curtain the page is about to be reset to the top: measure against the document top
      const top = covered ? r.top + window.scrollY : r.top;
      const onScreen = top < vh && top + r.height > 0;
      if (onScreen && !covered) continue; // first paint: never hide what is already visible
      el.dataset.unveil = "armed";
      if (onScreen) pending.push(el);
      else {
        const host = el.parentElement ?? el;
        watch.set(host, el);
        io.observe(host);
      }
    }
    const unsubLift = subscribePageLift(() => {
      pending.forEach((el, i) => show(el, 120 + Math.min(i, 4) * 90));
    });

    // ── parallax + settle (GSAP) ──
    const parallax = Array.from(document.querySelectorAll<HTMLElement>("main [data-parallax]"));
    const settle = Array.from(document.querySelectorAll<HTMLElement>("main [data-settle]"));
    if (parallax.length || settle.length) {
      void (async () => {
        const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
        if (disposed) return;
        gsap.registerPlugin(ScrollTrigger);
        const ctx = gsap.context(() => {
          for (const frame of parallax) {
            const imgs = frame.querySelectorAll("img");
            if (!imgs.length) continue;
            const h = frame.getBoundingClientRect().height || 1;
            const amount = Math.min(40, h * 0.08);
            gsap.set(imgs, { scale: 1 + (amount * 2) / h + 0.01, force3D: true });
            gsap.fromTo(
              imgs,
              { y: -amount },
              {
                y: amount,
                ease: "none",
                scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true },
              },
            );
          }
          for (const panel of settle) {
            gsap.fromTo(
              panel,
              { scale: 0.94 },
              {
                scale: 1,
                ease: "none",
                scrollTrigger: { trigger: panel, start: "top bottom", end: "top 45%", scrub: 0.5 },
              },
            );
          }
        });
        // late layout changes (fonts, images, the 3D section) → re-measure once things settle
        const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 600);
        killGsap = () => {
          window.clearTimeout(refresh);
          ctx.revert();
        };
      })();
    }

    return () => {
      disposed = true;
      timers.forEach((t) => window.clearTimeout(t));
      io.disconnect();
      // leave nothing hidden behind (StrictMode re-runs, fast route changes)
      for (const el of targets) {
        if (el.dataset.unveil === "armed") delete el.dataset.unveil;
        else if (el.dataset.unveil === "in") el.dataset.unveil = "done";
      }
      unsubLift();
      killGsap();
    };
  }, [pathname]);

  return null;
}
