"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "@/components/motion/intro";
import s from "./home.module.css";

/**
 * Horizontal photo strip. Desktop (≥1024px, motion allowed): the section pins and vertical scroll drives the
 * track sideways (GSAP ScrollTrigger, synced with Lenis by the layout). Mobile / reduced motion / no JS: a
 * native, swipeable overflow-x row with scroll snap; on touch the photo nearest the centre turns to colour.
 */
export function HorizontalStrip({
  head,
  children,
  label,
  count,
  labelledBy,
}: {
  head: ReactNode;
  children: ReactNode;
  label: string;
  count: number;
  labelledBy: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!section || !viewport || !track) return;
    const items = Array.from(track.children) as HTMLElement[];

    const setProgress = (p: number) => {
      if (barRef.current)
        barRef.current.style.transform = `scaleX(${Math.max(0.02, p).toFixed(4)})`;
      if (counterRef.current) {
        const i = Math.min(count, Math.max(1, Math.round(p * (count - 1)) + 1));
        counterRef.current.textContent = String(i).padStart(2, "0");
      }
    };

    // native scrolling (mobile, reduced motion): progress + "active" photo near the centre
    const onNativeScroll = () => {
      const max = viewport.scrollWidth - viewport.clientWidth;
      setProgress(max > 0 ? viewport.scrollLeft / max : 0);
      const mid =
        viewport.getBoundingClientRect().left + viewport.clientWidth / 2;
      let best: HTMLElement | null = null;
      let bestD = Infinity;
      for (const el of items) {
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) {
          bestD = d;
          best = el;
        }
      }
      const coarse = window.matchMedia("(hover: none)").matches;
      for (const el of items) {
        const photo = el.querySelector<HTMLElement>(".photo-hover");
        if (photo)
          photo.dataset.active = coarse && el === best ? "true" : "false";
      }
    };

    let cleanup = () => {};
    let cancelled = false;

    const native = () => {
      viewport.addEventListener("scroll", onNativeScroll, { passive: true });
      onNativeScroll();
      return () => viewport.removeEventListener("scroll", onNativeScroll);
    };

    if (prefersReducedMotion()) {
      cleanup = native();
      return () => cleanup();
    }

    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        section.dataset.pinned = "true";
        const distance = () =>
          Math.max(0, track.scrollWidth - viewport.clientWidth);
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
            onUpdate: (self) => setProgress(self.progress),
            onRefresh: (self) => setProgress(self.progress),
          },
        });
        return () => {
          tween.scrollTrigger?.kill();
          tween.kill();
          gsap.set(track, { clearProps: "transform" });
          delete section.dataset.pinned;
        };
      });
      mm.add("(max-width: 1023.98px)", () => native());
      // images above may change layout after load; keep the pin distances right
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh, { once: true });
      cleanup = () => {
        window.removeEventListener("load", refresh);
        mm.revert();
      };
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [count]);

  return (
    // GSAP wraps the pinned section in a pin-spacer; this wrapper keeps React's own DOM node outermost so
    // unmounting on a route change never calls removeChild on a moved node.
    <div>
      <section
        ref={sectionRef}
        className={`world-dark ${s.strip}`}
        aria-labelledby={labelledBy}
      >
        <div className={`container-v ${s.stripHead}`}>{head}</div>
        <div
          ref={viewportRef}
          className={s.stripViewport}
          role="region"
          aria-label={label}
          tabIndex={0}
        >
          <ul ref={trackRef} className={s.stripTrack}>
            {children}
          </ul>
        </div>
        <div className={`container-v ${s.stripFoot}`} aria-hidden="true">
          <span className={s.stripCounter}>
            <span ref={counterRef}>01</span>
            <span className={s.stripTotal}>
              {" "}
              / {String(count).padStart(2, "0")}
            </span>
          </span>
          <span className={s.stripBar}>
            <span ref={barRef} />
          </span>
        </div>
      </section>
    </div>
  );
}
