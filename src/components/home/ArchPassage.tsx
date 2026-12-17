"use client";

/**
 * ArchPassage — the pinned, scroll-driven walk through the arch (design system, motion item 6).
 *
 * Layout: a tall section (≈280svh) with a sticky full-viewport stage. Scroll progress through the
 * section (GSAP ScrollTrigger, works with the global Lenis provider) drives:
 *   - the 3D scene camera (dynamic import, after load + idle, only when the gates pass), or
 *   - the fallback: the mono arch photo slowly scaling towards the viewer (CSS transform),
 *   - the text beats, which crossfade at fixed progress points (real DOM text, readable by
 *     assistive tech at all times; hidden beats are only visually faded).
 * Reduced motion: no pinning, no transforms — the photo plus all beats, laid out statically.
 */

import Image from "next/image";
import { Component, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { canRunHeavyEffect, passesEffectGates, prefersReducedMotion, subscribeCapability, whenIdle } from "../three/gates";
import type { ArchSceneProps } from "./arch/ArchScene";
import { beatState } from "./arch/beats";
import styles from "./arch/ArchPassage.module.css";

export interface ArchBeat {
  kicker: string;
  title: string;
  body?: string;
}

export interface ArchPassageProps {
  /** 2–3 localized beats, shown in order as the camera moves through the arch. */
  beats: ArchBeat[];
  /** Mono arch photo for the no-3D / reduced-motion fallback (and the first paint). */
  fallbackImage: { src: string; alt: string };
  id?: string;
  /** Optional section tag, e.g. "03 · A boltív" (mono, boxed number). */
  tag?: string;
  /** Optional visually hidden h2 for the section; beat titles then render as h3. */
  heading?: string;
  className?: string;
}

type Mode = "fallback" | "loading" | "3d";

class SceneBoundary extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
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

export function ArchPassage({ beats, fallbackImage, id, tag, heading, className }: ArchPassageProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const beatRefs = useRef<Array<HTMLLIElement | null>>([]);
  const counterRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const progress = useRef(0);

  const [mode, setMode] = useState<Mode>("fallback");
  const [ready, setReady] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [Scene, setScene] = useState<ComponentType<ArchSceneProps> | null>(null);
  const [tier, setTier] = useState({ mobile: false, maxDpr: 1.5 });

  const n = Math.max(1, beats.length);

  /* ---------------------------------------------------------------- scroll → progress → DOM */
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let kill = () => {};
    let cancelled = false;

    const apply = (p: number) => {
      progress.current = p;
      const reduced = prefersReducedMotion();
      for (let i = 0; i < beatRefs.current.length; i++) {
        const el = beatRefs.current[i];
        if (!el) continue;
        if (reduced) {
          el.style.opacity = "";
          el.style.transform = "";
          continue;
        }
        const s = beatState(i, n, p);
        el.style.opacity = s.o.toFixed(3);
        el.style.transform = `translate3d(0, ${s.y.toFixed(1)}px, 0)`;
        el.dataset.active = s.o > 0.5 ? "true" : "false";
      }
      if (photoRef.current && !reduced) {
        const e = p * p * (3 - 2 * p);
        photoRef.current.style.transform = `translate3d(0, ${(-3 * e).toFixed(2)}%, 0) scale(${(1.04 + 0.2 * e).toFixed(4)})`;
      }
      const current = Math.min(n, Math.floor(p * n) + 1);
      if (counterRef.current) counterRef.current.textContent = String(current).padStart(2, "0");
      if (barRef.current) barRef.current.style.transform = `scaleY(${p.toFixed(4)})`;
    };

    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const st = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => apply(self.progress),
        onRefresh: (self) => apply(self.progress),
      });
      apply(st.progress);
      kill = () => st.kill();
    })();

    apply(0);
    return () => {
      cancelled = true;
      kill();
    };
  }, [n]);

  /* ------------------------------------------------------------------- viewport + visibility */
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => setInView(e.isIntersecting)), {
      rootMargin: "0px",
    });
    io.observe(section);
    const onVis = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  /* --------------------------------------------------------------------- lazy 3D, gated */
  const toFallback = useCallback((error?: unknown) => {
    if (error && process.env.NODE_ENV !== "production") console.warn("[ArchPassage] fallback:", error);
    setMode("fallback");
    setScene(null);
    setReady(false);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !passesEffectGates()) return;
    const mobile = window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth < 768;
     
    setTier({ mobile, maxDpr: mobile ? 1.25 : 1.5 });

    let cancelIdle = () => {};
    let started = false;
    let alive = true;
    const near = new IntersectionObserver(
      (entries) => {
        if (started || !entries.some((e) => e.isIntersecting)) return;
        started = true;
        near.disconnect();
        cancelIdle = whenIdle(() => {
          if (!alive || !canRunHeavyEffect()) return;
          setMode("loading");
          import("./arch/ArchScene")
            .then((mod) => alive && setScene(() => mod.default))
            .catch((e) => alive && toFallback(e));
        });
      },
      { rootMargin: "120% 0px" },
    );
    near.observe(section);
    const unsubscribe = subscribeCapability(() => {
      if (!passesEffectGates()) toFallback();
    });
    return () => {
      alive = false;
      near.disconnect();
      cancelIdle();
      unsubscribe();
    };
  }, [toFallback]);

  const onReady = useCallback(() => {
    setMode((m) => (m === "loading" ? "3d" : m));
    setReady(true);
  }, []);

  const TitleTag = heading ? "h3" : "h2";

  return (
    <section
      ref={sectionRef}
      id={id}
      className={[styles.section, className].filter(Boolean).join(" ")}
      data-mode={mode}
      style={{ ["--arch-beats" as string]: n }}
    >
      {heading ? <h2 className={styles.srOnly}>{heading}</h2> : null}
      <div className={styles.stage}>
        <div className={styles.media} role="img" aria-label={fallbackImage.alt}>
          <div ref={photoRef} className={styles.photo}>
            <Image src={fallbackImage.src} alt="" fill sizes="100vw" className={styles.photoImg} />
          </div>
          <div className={styles.photoTint} />
          {Scene && mode !== "fallback" ? (
            <div className={styles.canvas} data-ready={ready ? "true" : "false"}>
              <SceneBoundary onError={toFallback}>
                <Scene
                  progress={progress}
                  active={inView && pageVisible}
                  mobile={tier.mobile}
                  maxDpr={tier.maxDpr}
                  onReady={onReady}
                  onSlow={() => toFallback()}
                  onError={toFallback}
                />
              </SceneBoundary>
            </div>
          ) : null}
          <div className={styles.scrim} />
          <div className={styles.grain} />
        </div>

        {tag ? (
          <p className={styles.tag}>
            <span className={styles.tagBox}>{tag.split("·")[0].trim()}</span>
            {tag.includes("·") ? <span>{tag.split("·").slice(1).join("·").trim()}</span> : null}
          </p>
        ) : null}

        <ol className={styles.beats}>
          {beats.map((beat, i) => (
            <li
              key={i}
              ref={(el) => {
                beatRefs.current[i] = el;
              }}
              className={styles.beat}
              data-index={i}
            >
              <p className={styles.kicker}>
                <span className={styles.dot} aria-hidden="true" />
                {beat.kicker}
              </p>
              <TitleTag className={styles.title}>{beat.title}</TitleTag>
              {beat.body ? <p className={styles.body}>{beat.body}</p> : null}
            </li>
          ))}
        </ol>

        <div className={styles.progress} aria-hidden="true">
          <span className={styles.counter}>
            <span ref={counterRef}>01</span>
            <span className={styles.counterTotal}> / {String(n).padStart(2, "0")}</span>
          </span>
          <span className={styles.track}>
            <span ref={barRef} className={styles.bar} />
          </span>
        </div>
      </div>
    </section>
  );
}

export default ArchPassage;
