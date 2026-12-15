"use client";

import dynamic from "next/dynamic";
import type { HeroMirrorProps, BoomboxObjectProps } from "@/components/three/types";

/**
 * Client-only entry points to the 3D layer. next/dynamic + ssr:false keeps the wrappers (and, through
 * SceneMount's own dynamic import, three.js) out of the server render and the initial bundle.
 * The site always renders a static fallback underneath, so nothing here can delay LCP.
 */
const HeroMirror = dynamic(() => import("@/components/three/HeroMirror").then((m) => m.HeroMirror), {
  ssr: false,
  loading: () => null,
});

const BoomboxObject = dynamic(() => import("@/components/three/BoomboxObject").then((m) => m.BoomboxObject), {
  ssr: false,
  loading: () => null,
});

export function LazyHeroMirror(props: HeroMirrorProps) {
  return <HeroMirror {...props} />;
}

export function LazyBoombox(props: BoomboxObjectProps) {
  return <BoomboxObject {...props} />;
}
