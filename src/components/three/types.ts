/**
 * Public + internal types for the 3D layer. NO three.js imports here: this file is shared by the
 * server-safe fallback, the tiny client wrappers and the lazily loaded scene chunks.
 */

export interface MirrorImage {
  /** Public path or URL of the photo (e.g. "/textures/hero-room.jpg"). */
  src: string;
  /** Intrinsic pixel size of the photo (used for cover-fit in 3D and for next/image). */
  width: number;
  height: number;
  /** Localised alt text. The 3D canvas is decorative; the fallback <img> carries this alt. */
  alt: string;
}

export type HeroMirrorVariant = "hero" | "compact";
export type Department = "men" | "women";

export interface HeroMirrorProps {
  image: MirrorImage;
  className?: string;
  variant?: HeroMirrorVariant;
}

export interface ArchesSceneProps {
  /** Which arch is opened / brightened. `null` or omitted = both at rest. */
  active?: Department | null;
  className?: string;
}

export interface BoomboxObjectProps {
  className?: string;
}

/** Props every lazily loaded scene module receives from <SceneMount>. */
export interface SceneRuntimeProps {
  /** True while the container is in (or near) the viewport and the tab is visible. Render only then. */
  active: boolean;
  /** Coarse pointer / small screen: lower DPR, fewer particles. */
  mobile: boolean;
  /** Max device pixel ratio for this device class (1.5 desktop, 1.25 mobile). */
  maxDpr: number;
  /** The element that wraps the canvas (for pointer + scroll measurement). */
  container: HTMLElement;
  /** Call once the first frame with all textures has been drawn: the wrapper then fades the canvas in. */
  onReady: () => void;
  /** Call on any non-render error (texture load, context loss): the wrapper keeps the fallback. */
  onError: (error: unknown) => void;
}

/** Shape of the 3D geometry shared by the 3D frame and the CSS fallback (so both line up). */
export const MIRROR_GEOMETRY = {
  /** Sight (glass) opening: width and height of the straight part, arch radius = width / 2. */
  openingWidth: 1.2,
  openingRectHeight: 1.12,
  /** Width of the moulded gilt band around the opening. */
  band: 0.17,
} as const;

export const MIRROR_OUTER = {
  width: MIRROR_GEOMETRY.openingWidth + 2 * MIRROR_GEOMETRY.band,
  height:
    MIRROR_GEOMETRY.openingRectHeight + MIRROR_GEOMETRY.openingWidth / 2 + 2 * MIRROR_GEOMETRY.band,
} as const;

/** Fraction of the container the mirror occupies at rest (3D fit and CSS fallback use the same numbers). */
export const MIRROR_FIT = {
  hero: { height: 0.8, width: 0.8 },
  compact: { height: 0.86, width: 0.86 },
} as const;
