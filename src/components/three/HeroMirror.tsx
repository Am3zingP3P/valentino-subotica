"use client";

import { SceneMount } from "./SceneMount";
import type { HeroMirrorProps } from "./types";

// Module-level loader: stable identity, and the only reference to the three.js chunk.
const loadScene = () => import("./scenes/HeroMirrorCanvas");

/**
 * The gilded mirror hero. Renders nothing until the device qualifies and the page is idle, then
 * fades a WebGL canvas in over whatever sits beneath it (render <HeroMirrorFallback> underneath).
 * Fills its nearest positioned ancestor.
 */
export function HeroMirror({ image, className, variant = "hero" }: HeroMirrorProps) {
  return <SceneMount load={loadScene} sceneProps={{ image, variant }} className={className} />;
}

export default HeroMirror;
