// TEMPORARY 3D test route (3D agent). Deleted before hand-off.
import { HeroMirrorFallback } from "@/components/three";
import { Harness } from "./Harness";

const image = { src: "/textures/hero-room.jpg", width: 1200, height: 1588, alt: "Valentino salon interior" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const scene = sp.scene ?? "hero";
  const variant = sp.variant === "compact" ? "compact" : "hero";
  const fallbackOnly = sp.fallback === "1";
  if (scene === "hero") {
    return (
      <div style={{ position: "relative", width: "100vw", height: "100svh" }}>
        <HeroMirrorFallback image={image} variant={variant} />
        {!fallbackOnly && <Harness scene="hero" image={image} variant={variant} />}
      </div>
    );
  }
  if (scene === "arches") {
    return (
      <div style={{ position: "relative", width: "100vw", height: "100svh", background: "#f6e7bf" }}>
        <Harness scene="arches" active={(sp.active as "men" | "women" | undefined) ?? null} />
      </div>
    );
  }
  return (
    <div style={{ position: "relative", width: "100vw", height: "100svh", background: sp.bg ?? "#faf5ea" }}>
      <Harness scene="boombox" />
    </div>
  );
}
