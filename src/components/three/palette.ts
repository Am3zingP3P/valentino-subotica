/**
 * Colours of the 3D layer, taken from the real room (and docs/PLAN.md tokens). Shared by the CSS
 * fallbacks and the GLSL backgrounds so the canvas cross-fades over the fallback without a jump.
 * No three.js imports here.
 */

export const PALETTE = {
  saffron: "#E0A526",
  ochre: "#C9861A",
  butter: "#F6E7BF",
  ivory: "#FAF5EA",
  green: "#3E5A2B",
  lime: "#A6C43B",
  gilt: "#B89456",
  walnut: "#5B4636",
  espresso: "#2A211C",
  charcoal: "#1C1B1A",
} as const;

/** Hero backdrop: soft lamp glow (saffron) falling off to espresso. CSS radial-gradient semantics. */
export const HERO_BACKDROP = {
  /** Ellipse centre, fraction of the box (x from left, y from top). */
  center: [0.5, 0.34] as const,
  /** Ellipse radii, fraction of the box width / height. */
  radius: [0.9, 0.78] as const,
  stops: [
    [0.0, "#D4952C"],
    [0.22, "#A86B1D"],
    [0.55, "#4E3A2C"],
    [1.0, "#231B17"],
  ] as const,
};

export function heroBackdropCss(): string {
  const { center, radius, stops } = HERO_BACKDROP;
  const s = stops.map(([t, c]) => `${c} ${(t * 100).toFixed(1)}%`).join(", ");
  return `radial-gradient(${radius[0] * 100}% ${radius[1] * 100}% at ${center[0] * 100}% ${center[1] * 100}%, ${s})`;
}

/** Cover-fit focus of the hero photo (object-position), same in CSS and 3D. */
export const HERO_PHOTO_FOCUS = [0.5, 0.42] as const;
