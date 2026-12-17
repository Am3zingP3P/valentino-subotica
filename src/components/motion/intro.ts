/**
 * Intro (loader) state shared by the Loader, the reveals and anything that waits for the hero moment.
 * Source of truth is `<html data-intro="pending|done">`, set before paint by the inline script in the
 * locale layout (INTRO_SCRIPT) and flipped to "done" by the Loader. Non-React code can listen for the
 * `valentino:intro-done` window event.
 */
export const INTRO_EVENT = "valentino:intro-done";
export const INTRO_KEY = "vl-intro";

/** Paths (after the locale) where the site must stay calm: no loader, no smooth scroll. */
export const CALM_PATH = /^\/(hu\/foglalas|sr\/zakazivanje|en\/book)(\/|$)|^\/admin(\/|$)/;

/**
 * Runs in <head> before paint: marks JS, decides whether the intro plays (first visit per session, not on
 * booking routes, not under reduced motion). Keep it tiny and dependency-free.
 */
export const INTRO_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("js");var s="done";try{if(!sessionStorage.getItem("${INTRO_KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&!${CALM_PATH.toString()}.test(location.pathname)){s="pending"}}catch(e){}d.dataset.intro=s})();`;

export function isIntroDone() {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.intro !== "pending";
}

export function markIntroDone() {
  const html = document.documentElement;
  if (html.dataset.intro === "done") return;
  html.dataset.intro = "done";
  window.dispatchEvent(new Event(INTRO_EVENT));
}

export function subscribeIntro(cb: () => void) {
  window.addEventListener(INTRO_EVENT, cb);
  return () => window.removeEventListener(INTRO_EVENT, cb);
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Page curtain (PageCurtain.tsx): while the ink curtain covers the screen during a client navigation,
 * `<html data-pt="cover">` is set and reveals hold; `valentino:pt-lift` fires as the curtain starts to lift
 * so the new page's hero copy rises in with it.
 */
export const PT_LIFT_EVENT = "valentino:pt-lift";

export function isPageCovered() {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.pt === "cover";
}

export function subscribePageLift(cb: () => void) {
  window.addEventListener(PT_LIFT_EVENT, cb);
  return () => window.removeEventListener(PT_LIFT_EVENT, cb);
}
