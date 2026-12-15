"use client";

import { Component, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  isMobileTier,
  passesCheapChecks,
  probeWebGL2,
  subscribeCapability,
  whenIdle,
} from "./capability";
import type { SceneRuntimeProps } from "./types";

/**
 * Robust loading wrapper shared by every 3D scene.
 *
 * (a) renders nothing until mounted                     (f) DPR cap: 1.5 desktop, 1.25 mobile
 * (b) capability gate (see capability.ts)               (g) unmount → R3F disposes renderer, scenes dispose GPU resources
 * (c) imports the scene chunk only after load + idle    (h) any error → render null, the site's fallback stays
 *     and when the container is near the viewport       (i) aria-hidden, pointer-events: none, fills the nearest
 * (d) fades the canvas in once the first frame is drawn     positioned ancestor (no layout shift)
 * (e) `active` = in viewport && tab visible → scenes stop their frame loop otherwise
 */

type SceneModule<P> = { default: ComponentType<P & SceneRuntimeProps> };

type Stage = "waiting" | "loading" | "mounted" | "ready" | "failed";

export interface SceneMountProps<P extends object> {
  load: () => Promise<SceneModule<P>>;
  sceneProps: P;
  className?: string;
  /** Start loading this far before the container scrolls into view. */
  loadMargin?: string;
  fadeMs?: number;
}

class SceneErrorBoundary extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function SceneMount<P extends object>({
  load,
  sceneProps,
  className,
  loadMargin = "50% 0px",
  fadeMs = 900,
}: SceneMountProps<P>) {
  const [mounted, setMounted] = useState(false);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<Stage>("waiting");
  const [Scene, setScene] = useState<ComponentType<P & SceneRuntimeProps> | null>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [tier, setTier] = useState({ mobile: false, maxDpr: 1.5 });

  const fail = useCallback((error?: unknown) => {
    if (process.env.NODE_ENV !== "production" && error) {
      console.warn("[3D] keeping the static fallback:", error);
    }
    setStage("failed");
  }, []);

  // (a) + (b) cheap checks, live re-evaluation (e.g. user turns on reduced motion)
  useEffect(() => {
    // Client-only facts (matchMedia, connection) must be read after hydration: one deliberate re-render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    const mobile = isMobileTier();
    setTier({ mobile, maxDpr: mobile ? 1.25 : 1.5 });
    if (!passesCheapChecks()) setStage("failed");
    const unsubscribe = subscribeCapability(() => {
      if (!passesCheapChecks()) setStage("failed");
    });
    const onVisibility = () => setPageVisible(document.visibilityState !== "hidden");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // (c) + (e) viewport observers
  useEffect(() => {
    if (!el || typeof IntersectionObserver === "undefined") {
      if (el) {
        // No IntersectionObserver (very old browsers): treat as visible.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setNear(true);
        setInView(true);
      }
      return;
    }
    const nearObserver = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setNear(true)),
      { rootMargin: loadMargin },
    );
    const viewObserver = new IntersectionObserver(
      (entries) => entries.forEach((e) => setInView(e.isIntersecting)),
      { rootMargin: "0px" },
    );
    nearObserver.observe(el);
    viewObserver.observe(el);
    return () => {
      nearObserver.disconnect();
      viewObserver.disconnect();
    };
  }, [el, loadMargin]);

  // (c) lazy import after load + idle, once near the viewport (started at most once)
  const started = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!near || stage !== "waiting" || started.current) return;
    const cancelIdle = whenIdle(() => {
      if (started.current || !alive.current) return;
      started.current = true;
      if (!probeWebGL2()) {
        fail();
        return;
      }
      setStage((s) => (s === "waiting" ? "loading" : s));
      load()
        .then((mod) => {
          if (!alive.current) return;
          setScene(() => mod.default);
          setStage((s) => (s === "loading" ? "mounted" : s));
        })
        .catch((error) => alive.current && fail(error));
    });
    return cancelIdle;
  }, [near, stage, load, fail]);

  const onReady = useCallback(() => {
    setStage((s) => (s === "mounted" ? "ready" : s));
  }, []);

  if (!mounted || stage === "failed") return null;

  return (
    <div
      ref={setEl}
      aria-hidden="true"
      className={className}
      data-3d-stage={stage}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        contain: "strict",
        opacity: stage === "ready" ? 1 : 0,
        transition: `opacity ${fadeMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      }}
    >
      {Scene && el && (stage === "mounted" || stage === "ready") ? (
        <SceneErrorBoundary onError={fail}>
          <Scene
            {...sceneProps}
            active={inView && pageVisible}
            mobile={tier.mobile}
            maxDpr={tier.maxDpr}
            container={el}
            onReady={onReady}
            onError={fail}
          />
        </SceneErrorBoundary>
      ) : null}
    </div>
  );
}
