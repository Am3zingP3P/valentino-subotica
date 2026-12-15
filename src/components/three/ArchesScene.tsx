"use client";

import { SceneMount } from "./SceneMount";
import type { ArchesSceneProps } from "./types";

const loadScene = () => import("./scenes/ArchesCanvas");

/**
 * Two vaulted arches: saffron front room (men) and lime-green back room (women). `active` opens /
 * brightens one side. Decorative; fills its nearest positioned ancestor; the site keeps its own
 * static panels underneath as the fallback.
 */
export function ArchesScene({ active = null, className }: ArchesSceneProps) {
  return <SceneMount load={loadScene} sceneProps={{ side: active }} className={className} loadMargin="25% 0px" />;
}

export default ArchesScene;
