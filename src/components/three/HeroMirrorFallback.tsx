import Image from "next/image";
import type { CSSProperties } from "react";
import { HERO_PHOTO_FOCUS, PALETTE, heroBackdropCss } from "./palette";
import { MIRROR_FIT, MIRROR_GEOMETRY, MIRROR_OUTER, type HeroMirrorVariant, type MirrorImage } from "./types";

/**
 * Server-safe static version of the hero mirror (NO three.js, no client JS of its own).
 * Renders instantly for LCP: the same photo in a CSS arch inside a gilt band with a double gilt
 * hairline, on the same saffron-to-espresso backdrop the 3D scene draws, at the same size and
 * position as the 3D mirror at rest, so <HeroMirror> can cross-fade over it.
 *
 * It fills its parent: give the parent a size (height or aspect-ratio) and `position: relative`.
 */
export interface HeroMirrorFallbackProps {
  image: MirrorImage;
  className?: string;
  variant?: HeroMirrorVariant;
  /** LCP image: preload + fetchPriority high (default true). Set false when used below the fold. */
  priority?: boolean;
  /** `sizes` for next/image. Default assumes the mirror is at most ~44vw wide on desktop. */
  sizes?: string;
}

const ARCH_RADIUS = "9999px 9999px 0 0";

export function HeroMirrorFallback({
  image,
  className,
  variant = "hero",
  priority = true,
  sizes = "(min-width: 1024px) 44vw, 82vw",
}: HeroMirrorFallbackProps) {
  const fit = MIRROR_FIT[variant];
  const { width: W, height: H } = MIRROR_OUTER;
  const { band } = MIRROR_GEOMETRY;
  const bandX = (band / W) * 100;
  const bandY = (band / H) * 100;
  // Same fit rule as the 3D camera: min(height fraction, width fraction converted via aspect).
  const frameHeight = `min(${(fit.height * 100).toFixed(2)}cqh, ${((fit.width * 100 * H) / W).toFixed(2)}cqw)`;

  const root: CSSProperties = {
    position: "relative",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    containerType: "size",
    background: heroBackdropCss(),
  };

  const frame: CSSProperties = {
    position: "absolute",
    left: "50%",
    top: "50%",
    height: frameHeight,
    aspectRatio: `${W} / ${H}`,
    transform: "translate(-50%, -50%)",
    filter: "drop-shadow(0 2.2cqh 3cqh rgb(20 12 6 / 0.45))",
  };

  // Gilt band: layered gradients approximate the burnished moulding (bright crowns, dark coves).
  const gilt: CSSProperties = {
    position: "absolute",
    inset: 0,
    borderRadius: ARCH_RADIUS,
    background: [
      "radial-gradient(90% 55% at 28% 8%, rgb(255 232 170 / 0.45), transparent 60%)",
      "linear-gradient(180deg, rgb(70 42 10 / 0.12), rgb(50 30 8 / 0.38))",
      "linear-gradient(112deg, #e7c26c 0%, #8a5f1c 15%, #f0d48b 29%, #6b4714 47%, #c99a45 63%, #87601f 79%, #4a3110 100%)",
    ].join(", "),
    boxShadow: [
      "inset 0 0 0 1px rgb(255 236 186 / 0.5)",
      "inset 0 0 0 0.5cqh rgb(70 44 12 / 0.35)",
      "inset 0.25cqh 0.35cqh 0.5cqh rgb(255 236 186 / 0.35)",
    ].join(", "),
  };

  // Pearl beads: a dotted border follows the arch at the 3D bead channel position.
  const pearlInsetX = ((band - 0.077) / W) * 100;
  const pearlInsetY = ((band - 0.077) / H) * 100;
  const pearls: CSSProperties = {
    position: "absolute",
    left: `${pearlInsetX}%`,
    right: `${pearlInsetX}%`,
    top: `${pearlInsetY}%`,
    bottom: `${pearlInsetY}%`,
    borderRadius: ARCH_RADIUS,
    border: "max(2px, 0.5cqh) dotted rgb(255 228 160 / 0.85)",
    filter: "drop-shadow(0 0.1cqh 0.1cqh rgb(60 36 8 / 0.6))",
  };

  // Outer hairline (second gilt line), a few px outside the frame.
  const hairline: CSSProperties = {
    position: "absolute",
    inset: "-1.6%",
    borderRadius: ARCH_RADIUS,
    border: `1px solid ${PALETTE.gilt}`,
    opacity: 0.7,
  };

  const glass: CSSProperties = {
    position: "absolute",
    left: `${bandX}%`,
    right: `${bandX}%`,
    top: `${bandY}%`,
    bottom: `${bandY}%`,
    borderRadius: ARCH_RADIUS,
    overflow: "hidden",
    background: PALETTE.espresso,
    boxShadow: "0 0 0 1px rgb(255 240 200 / 0.7), 0 0 0 0.45cqh rgb(232 196 112 / 0.9), 0 0 0 0.65cqh rgb(80 52 14 / 0.6)",
  };

  // Mirror treatment: antique glaze, lamp sheen, edge shadow cast by the frame lip.
  const glaze: CSSProperties = {
    position: "absolute",
    inset: 0,
    borderRadius: ARCH_RADIUS,
    background: [
      "linear-gradient(118deg, rgb(255 244 222 / 0.22) 0%, rgb(255 244 222 / 0.05) 26%, transparent 40%, transparent 62%, rgb(255 236 205 / 0.10) 74%, transparent 86%)",
      "linear-gradient(180deg, rgb(255 226 170 / 0.06), rgb(60 38 18 / 0.12))",
    ].join(", "),
    boxShadow: "inset 0 0 3.5cqh 0.4cqh rgb(30 20 12 / 0.55), inset 0.6cqh 0.9cqh 1.6cqh rgb(30 20 12 / 0.35)",
  };

  // Etched-glass line, inset like the real mirrors' engraving.
  const etched: CSSProperties = {
    position: "absolute",
    inset: "5.5%",
    borderRadius: ARCH_RADIUS,
    border: "1px solid rgb(255 246 228 / 0.42)",
  };

  return (
    <div className={className} style={root}>
      <div style={frame}>
        <div style={hairline} aria-hidden="true" />
        <div style={gilt} aria-hidden="true" />
        <div style={pearls} aria-hidden="true" />
        <div style={glass}>
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes={sizes}
            preload={priority}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            style={{
              objectFit: "cover",
              objectPosition: `${HERO_PHOTO_FOCUS[0] * 100}% ${HERO_PHOTO_FOCUS[1] * 100}%`,
            }}
          />
          <div style={glaze} aria-hidden="true" />
          <div style={etched} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default HeroMirrorFallback;
