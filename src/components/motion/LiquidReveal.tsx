"use client";

import Image, { getImageProps } from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { salonImage, type SalonImageId } from "@/components/site/salon-images";
import { salonMonoData } from "@/components/site/salon-images-mono.generated";
import { cx } from "@/components/ui/cx";
import { prefersReducedMotion } from "./intro";

// Brush parameters — skill §Motion 4. Do not tune without updating the skill.
const RADIUS = 143; // CSS px
const STOPS: [number, number][] = [
  [0, 1],
  [0.55, 0.82],
  [1, 0],
];
const DECAY = 0.016; // life lost per frame
const IDLE_RAMP = 0.004; // extra decay added per idle frame…
const IDLE_MAX = 0.5; // …up to this
const HARD_CLEAR = 120; // idle frames
const DPR_MAX = 2;
const STEP = RADIUS * 0.3; // interpolation step
const MAX_POINTS = 60;

type Pt = { x: number; y: number; life: number };

/**
 * Liquid photo reveal for heroes. The mono photo is a normal next/image (largest paint); a canvas above it
 * paints the colour photo through a soft radial brush that follows the pointer and fades away.
 * Touch devices get one slow automatic stroke. Reduced motion → mono only, no canvas.
 * Fills its positioned parent (add `absolute inset-0` or give it a size).
 */
export function LiquidReveal({
  id,
  sizes,
  priority = false,
  position = "50% 50%",
  className,
  alt,
  autoStroke = "touch",
}: {
  id: SalonImageId;
  sizes: string;
  priority?: boolean;
  position?: string;
  className?: string;
  alt?: string;
  autoStroke?: "touch" | "always" | "never";
}) {
  const t = useTranslations("site.images");
  const img = salonImage(id);
  const mono = (salonMonoData as Record<string, { monoSrc: string; monoBlur: string } | undefined>)[id];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let colour: HTMLImageElement | null = null;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let visible = false;
    let raf = 0;
    let points: Pt[] = [];
    let last: { x: number; y: number } | null = null;
    let idleFrames = 0;
    let idleFade = 0;
    let movedThisFrame = false;
    let autoPlayed = false;

    const [px, py] = position.split(/\s+/).map((v) => parseFloat(v) / 100);
    const posX = Number.isFinite(px) ? px : 0.5;
    const posY = Number.isFinite(py) ? py : 0.5;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const drawCover = () => {
      if (!colour) return;
      const iw = colour.naturalWidth;
      const ih = colour.naturalHeight;
      const s = Math.max((w * dpr) / iw, (h * dpr) / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.drawImage(colour, (w * dpr - dw) * posX, (h * dpr - dh) * posY, dw, dh);
    };

    const frame = () => {
      raf = 0;
      if (!movedThisFrame) {
        idleFrames++;
        idleFade = Math.min(IDLE_MAX, idleFade + IDLE_RAMP);
      }
      movedThisFrame = false;
      const decay = DECAY + (idleFrames > 0 ? idleFade : 0);
      for (const p of points) p.life -= decay;
      points = points.filter((p) => p.life > 0);
      if (idleFrames > HARD_CLEAR) points = [];

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (points.length && colour) {
        const r = RADIUS * dpr;
        for (const p of points) {
          const x = p.x * dpr;
          const y = p.y * dpr;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          for (const [o, a] of STOPS) g.addColorStop(o, `rgba(0,0,0,${a * p.life})`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-in";
        drawCover();
        ctx.globalCompositeOperation = "source-over";
      }
      if (points.length) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    };

    const addPoint = (x: number, y: number) => {
      if (last) {
        const dx = x - last.x;
        const dy = y - last.y;
        const dist = Math.hypot(dx, dy);
        const n = Math.floor(dist / STEP);
        for (let i = 1; i <= n; i++) points.push({ x: last.x + (dx * i) / (n + 1), y: last.y + (dy * i) / (n + 1), life: 1 });
      }
      points.push({ x, y, life: 1 });
      if (points.length > MAX_POINTS) points.splice(0, points.length - MAX_POINTS);
      last = { x, y };
      idleFrames = 0;
      idleFade = 0;
      movedThisFrame = true;
      kick();
    };

    const onMove = (e: PointerEvent) => {
      if (!visible || !colour) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < -RADIUS || y < -RADIUS || x > r.width + RADIUS || y > r.height + RADIUS) {
        last = null;
        return;
      }
      addPoint(x, y);
    };

    const autoStrokeRun = () => {
      if (autoPlayed || !colour || !visible) return;
      const touch = window.matchMedia("(hover: none)").matches;
      if (autoStroke === "never" || (autoStroke === "touch" && !touch)) return;
      autoPlayed = true;
      const dur = 2600;
      const t0 = performance.now();
      last = null;
      const tick = (now: number) => {
        if (disposed) return;
        const p = Math.min(1, (now - t0) / dur);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const x = -0.1 * w + e * 1.2 * w;
        const y = h * (0.52 + Math.sin(e * Math.PI * 2) * 0.14);
        addPoint(x, y);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) autoStrokeRun();
      },
      { threshold: 0.2 },
    );
    io.observe(wrap);
    window.addEventListener("pointermove", onMove, { passive: true });

    // load the colour photo after the page has settled (keeps the mono LCP uncontested)
    const load = () => {
      const { props } = getImageProps({ src: img.src, width: img.width, height: img.height, sizes, alt: "" });
      const im = new window.Image();
      im.decoding = "async";
      if (props.srcSet) {
        im.sizes = props.sizes ?? sizes;
        im.srcset = props.srcSet;
      }
      im.src = props.src;
      im.decode()
        .then(() => {
          if (disposed) return;
          colour = im;
          autoStrokeRun();
        })
        .catch(() => {});
    };
    let idleId = 0;
    const schedule = () => {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: object) => number }).requestIdleCallback;
      idleId = ric ? ric(load, { timeout: 1500 }) : window.setTimeout(load, 300);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("load", schedule);
      const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (cic) cic(idleId);
      else clearTimeout(idleId);
    };
  }, [img.src, img.width, img.height, sizes, position, autoStroke]);

  return (
    <div ref={wrapRef} className={cx("liquid", className)}>
      <Image
        src={mono?.monoSrc ?? img.src}
        alt={alt ?? t(id)}
        fill
        sizes={sizes}
        {...(priority ? { preload: true, fetchPriority: "high" as const } : { loading: "lazy" as const })}
        placeholder={priority ? "empty" : "blur"}
        blurDataURL={mono?.monoBlur ?? img.blurDataURL}
        className="liquid-base"
        style={{ objectPosition: position }}
      />
      <canvas ref={canvasRef} className="liquid-canvas" aria-hidden="true" />
    </div>
  );
}
