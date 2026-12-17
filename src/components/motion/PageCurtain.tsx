"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CALM_PATH, PT_LIFT_EVENT, prefersReducedMotion } from "./intro";
import { startSmoothScroll, stopSmoothScroll, useSmoothScroll } from "./SmoothScroll";

/** Timings (ms). Cover + lift = 700 ms; the route change happens while the screen is covered. */
const COVER_MS = 300;
const LIFT_MS = 400;
const NAV_TIMEOUT_MS = 6000;
const EASE_COVER = "cubic-bezier(0.7, 0, 0.3, 1)";
const EASE_LIFT = "cubic-bezier(0.76, 0, 0.24, 1)";

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const locSeg = (path: string) => path.split("/")[1] ?? "";

/**
 * Page-to-page ink curtain for the marketing pages (echo of the intro loader).
 *
 * A capture-phase click listener picks up plain left-clicks on same-origin links to another marketing page in
 * the same language, covers the screen with an ink panel that rises with a rounded (arched) leading edge, swaps
 * the route underneath (router.push, prefetched on click), resets scroll to the top, then lifts the panel with a
 * rounded trailing edge while the new hero copy rises in (reveals hold on `data-pt="cover"`).
 *
 * Never runs for: language switches, same-page/hash links, new-tab/modified clicks, downloads, external links,
 * anything to or from booking/admin, `data-no-curtain` links, or under prefers-reduced-motion. Browser
 * back/forward is untouched (no click → plain Next.js navigation with its own scroll restoration).
 * Animations are compositor-only (transform) via the Web Animations API, so no library is loaded.
 */
export function PageCurtain() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { lenis } = useSmoothScroll();
  const ref = useRef<HTMLDivElement>(null);
  const routeChanged = useRef<(() => void) | null>(null);
  const lenisRef = useRef(lenis);
  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  // resolves the pending navigation once the new route has committed
  useEffect(() => {
    routeChanged.current?.();
  }, [pathname]);

  useEffect(() => {
    let busy = false;

    const run = async (href: string) => {
      const el = ref.current;
      if (!el) return router.push(href);
      busy = true;
      const html = document.documentElement;
      const edgeTop = el.querySelector<HTMLElement>("[data-edge=top]");
      const edgeBottom = el.querySelector<HTMLElement>("[data-edge=bottom]");
      const h = window.innerHeight;
      const bulge = Math.round(h * 0.09);

      router.prefetch(href);
      document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
      stopSmoothScroll();
      html.dataset.pt = "cover";
      el.dataset.state = "on";

      // 1 · cover: rise from below, the arched top edge flattening as it lands
      const cover = el.animate(
        [{ transform: `translate3d(0, ${h + bulge}px, 0)` }, { transform: "translate3d(0, 0, 0)" }],
        { duration: COVER_MS, easing: EASE_COVER, fill: "forwards" },
      );
      edgeTop?.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(0)" }], {
        duration: COVER_MS,
        easing: "cubic-bezier(0.5, 0, 0.75, 0)",
        fill: "forwards",
      });
      await cover.finished.catch(() => {});

      // 2 · swap the route underneath
      const committed = new Promise<void>((resolve) => {
        routeChanged.current = resolve;
      });
      router.push(href, { scroll: false });
      await Promise.race([committed, wait(NAV_TIMEOUT_MS)]);
      routeChanged.current = null;
      window.scrollTo(0, 0);
      lenisRef.current?.scrollTo(0, { immediate: true, force: true });
      await nextFrame();
      await nextFrame();

      // 3 · lift: the panel leaves upwards with a rounded trailing edge; hero copy rises with it
      delete html.dataset.pt;
      window.dispatchEvent(new Event(PT_LIFT_EVENT));
      startSmoothScroll();
      const lift = el.animate(
        [{ transform: "translate3d(0, 0, 0)" }, { transform: `translate3d(0, ${-(h + bulge)}px, 0)` }],
        { duration: LIFT_MS, easing: EASE_LIFT, fill: "forwards" },
      );
      edgeBottom?.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], {
        duration: LIFT_MS * 0.6,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      });
      await lift.finished.catch(() => {});
      el.dataset.state = "off";
      el.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      // keyboard and screen-reader users land at the top of the new page
      document.getElementById("main")?.focus({ preventScroll: true });
      busy = false;
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.hasAttribute("data-no-curtain")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const from = window.location.pathname;
      const to = url.pathname;
      if (to === from) return; // same page / hash link
      if (locSeg(to) !== locSeg(from)) return; // language switch
      if (CALM_PATH.test(to) || CALM_PATH.test(from) || /^\/(api|_next)\//.test(to)) return;
      if (prefersReducedMotion() || !("animate" in HTMLElement.prototype)) return;
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;
      void run(url.pathname + url.search + url.hash);
    };

    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  // the curtain only exists on marketing routes
  if (CALM_PATH.test(pathname)) return null;

  return (
    <div ref={ref} className="pt-curtain" data-state="off" aria-hidden="true">
      <span className="pt-edge pt-edge-top" data-edge="top" />
      <span className="pt-edge pt-edge-bottom" data-edge="bottom" />
      <span className="pt-mark">
        Valentino<span className="logo-dot" />
      </span>
    </div>
  );
}
