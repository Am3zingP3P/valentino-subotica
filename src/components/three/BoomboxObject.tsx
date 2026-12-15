"use client";

import { SceneMount } from "./SceneMount";
import type { BoomboxObjectProps } from "./types";

const loadScene = () => import("./scenes/BoomboxCanvas");

/**
 * Low-poly vintage cassette boombox ("since the cassette days"). Transparent canvas, slowly turns,
 * plays along when hovered. Decorative; fills its nearest positioned ancestor.
 */
export function BoomboxObject({ className }: BoomboxObjectProps) {
  return <SceneMount load={loadScene} sceneProps={{}} className={className} loadMargin="25% 0px" />;
}

export default BoomboxObject;
