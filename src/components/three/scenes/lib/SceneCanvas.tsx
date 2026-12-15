import { Canvas, useFrame, useThree, type CameraProps } from "@react-three/fiber";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";

/**
 * Common R3F canvas for every scene:
 *  - DPR capped (1.5 desktop / 1.25 mobile) and lowered further if frames run slow
 *  - frame loop runs only while `active` (in viewport, tab visible); otherwise "never"
 *  - context loss → onError → the wrapper unmounts us and the static fallback stays
 *  - neutral tone mapping (keeps saffron / gilt hues true; ACES shifts yellows to orange)
 */
export interface SceneCanvasProps {
  active: boolean;
  maxDpr: number;
  alpha?: boolean;
  camera: CameraProps;
  exposure?: number;
  onError: (error: unknown) => void;
  children: ReactNode;
}

export function SceneCanvas({ active, maxDpr, alpha = false, camera, exposure = 1, onError, children }: SceneCanvasProps) {
  return (
    <Canvas
      dpr={[1, maxDpr]}
      frameloop={active ? "always" : "never"}
      gl={{
        antialias: true,
        alpha,
        premultipliedAlpha: true,
        stencil: false,
        depth: true,
        powerPreference: "default",
      }}
      camera={camera}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = exposure;
        if (alpha) gl.setClearColor(0x000000, 0);
        gl.domElement.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onError(new Error("WebGL context lost"));
          },
          { once: true },
        );
      }}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <Suspense fallback={null}>{children}</Suspense>
      <AdaptiveDpr maxDpr={maxDpr} />
    </Canvas>
  );
}

/** Calls `onReady` once `when` is true and two frames have been drawn (shaders compiled, textures up). */
export function ReadySignal({ when = true, onReady }: { when?: boolean; onReady: () => void }) {
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !when) return;
    frames.current += 1;
    if (frames.current >= 2) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

/** Steps the pixel ratio down (to 1) when the average frame time stays above ~22 ms (< 45 fps). */
function AdaptiveDpr({ maxDpr }: { maxDpr: number }) {
  const setDpr = useThree((s) => s.setDpr);
  const acc = useRef({ sum: 0, n: 0, dpr: maxDpr, skip: 30 });
  useEffect(() => {
    acc.current.dpr = Math.min(maxDpr, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  }, [maxDpr]);
  useFrame((_, delta) => {
    const a = acc.current;
    if (a.skip > 0) {
      a.skip -= 1; // ignore warm-up frames (shader compile, texture upload)
      return;
    }
    if (delta > 0.25) return; // tab switch / resumed loop
    a.sum += delta;
    a.n += 1;
    if (a.n >= 90) {
      const avg = a.sum / a.n;
      a.sum = 0;
      a.n = 0;
      if (avg > 0.022 && a.dpr > 1) {
        a.dpr = Math.max(1, a.dpr - 0.25);
        setDpr(a.dpr);
        a.skip = 20;
      }
    }
  });
  return null;
}

/** Dispose helper for objects created in useMemo. */
export function useDisposable<T extends { dispose: () => void }>(items: Array<T | null | undefined>) {
  useEffect(
    () => () => items.forEach((i) => i?.dispose()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    items,
  );
}
