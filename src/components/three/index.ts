/**
 * Public API of the 3D layer (docs/CONTRACT.md §3, docs/3D.md).
 *
 * Nothing exported here imports three.js statically: the scene modules are pulled in with dynamic
 * import() by <SceneMount> after load + idle, so three / R3F only ever land in lazy chunks.
 * HeroMirrorFallback is server-safe (no "use client", no three).
 */
export { HeroMirror } from "./HeroMirror";
export { HeroMirrorFallback } from "./HeroMirrorFallback";
export type { HeroMirrorFallbackProps } from "./HeroMirrorFallback";
export { ArchesScene } from "./ArchesScene";
export { BoomboxObject } from "./BoomboxObject";
export { useCanRender3D } from "./capability";
export type {
  ArchesSceneProps,
  BoomboxObjectProps,
  Department,
  HeroMirrorProps,
  HeroMirrorVariant,
  MirrorImage,
} from "./types";
