"use client";
// TEMPORARY 3D test route (3D agent). Mirrors how the SITE agent will import the scenes.
import dynamic from "next/dynamic";
import type { MirrorImage } from "@/components/three";

const HeroMirror = dynamic(() => import("@/components/three").then((m) => m.HeroMirror), { ssr: false });
const ArchesScene = dynamic(() => import("@/components/three").then((m) => m.ArchesScene), { ssr: false });
const BoomboxObject = dynamic(() => import("@/components/three").then((m) => m.BoomboxObject), { ssr: false });

export function Harness(props: { scene: string; image?: MirrorImage; variant?: "hero" | "compact"; active?: "men" | "women" | null }) {
  if (props.scene === "hero" && props.image) return <HeroMirror image={props.image} variant={props.variant} />;
  if (props.scene === "arches") return <ArchesScene active={props.active ?? null} />;
  return <BoomboxObject />;
}
