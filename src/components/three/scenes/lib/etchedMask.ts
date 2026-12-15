import * as THREE from "three";
import type { ArchSpec } from "./archFrame";

/**
 * Etched-glass ornament for the mirror, drawn at runtime with Canvas2D (crisp at any size, no
 * download). Modelled on the salon's own mirrors: a fine engraved line running parallel to the
 * frame, notched quarter-circle corners with small curls, and a fleuron under the arch crown.
 * Returned as a single-channel mask in "opening space" (same UVs as the glass geometry).
 */
export function createEtchedMask(spec: ArchSpec, pixelWidth = 768): THREE.CanvasTexture {
  const { halfWidth: w, rectHeight: h } = spec;
  const S = pixelWidth / (2 * w);
  const W = pixelWidth;
  const H = Math.round((h + w) * S);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  // shape coords (x right, y up, opening bottom = 0) → canvas px
  const X = (x: number) => (x + w) * S;
  const Y = (y: number) => (h + w - y) * S;

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const e = 0.062; // inset from the sight edge
  const c = 0.13; // corner notch radius
  const L = -w + e;
  const R = w - e;
  const B = e;

  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(X(x), Y(y), r * S, 0, Math.PI * 2);
    ctx.fill();
  };
  /** Teardrop leaf from (x, y) along direction (dx, dy) (shape units, y up). */
  const leaf = (x: number, y: number, dx: number, dy: number, len: number) => {
    const n = Math.hypot(dx, dy) || 1;
    const ux = dx / n;
    const uy = dy / n;
    const px = -uy;
    const py = ux;
    const tx = x + ux * len;
    const ty = y + uy * len;
    const wv = len * 0.32;
    ctx.beginPath();
    ctx.moveTo(X(x), Y(y));
    ctx.quadraticCurveTo(X(x + ux * len * 0.5 + px * wv), Y(y + uy * len * 0.5 + py * wv), X(tx), Y(ty));
    ctx.quadraticCurveTo(X(x + ux * len * 0.5 - px * wv), Y(y + uy * len * 0.5 - py * wv), X(x), Y(y));
    ctx.stroke();
  };
  /** Inward spiral whose outer start sits on top of (cx, cy + r), curling towards the centre line. */
  const spiral = (cx: number, cy: number, r: number, side: number) => {
    ctx.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = Math.PI / 2 - t * Math.PI * 1.7; // start at top, curl outward then under (mirrored by side)
      const rr = r * (1 - 0.72 * t);
      const x = cx + side * Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(X(x), Y(y));
      else ctx.lineTo(X(x), Y(y));
    }
    ctx.stroke();
  };

  const draw = (lineWidth: number, alpha: number, blur: number) => {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.filter = blur > 0 ? `blur(${blur}px)` : "none";

    // Main engraved line: left side → arch → right side.
    ctx.beginPath();
    ctx.moveTo(X(L), Y(B + c));
    ctx.lineTo(X(L), Y(h));
    // canvas y is flipped, so the arch over the top runs anticlockwise in canvas space
    ctx.arc(X(0), Y(h), (R - 0) * S, Math.PI, 0, false);
    ctx.lineTo(X(R), Y(B + c));
    ctx.stroke();

    // Bottom line.
    ctx.beginPath();
    ctx.moveTo(X(L + c), Y(B));
    ctx.lineTo(X(R - c), Y(B));
    ctx.stroke();

    // Notched corners (quarter circles bowing into the glass), a leaf pair and a dot in each notch.
    for (const side of [-1, 1] as const) {
      const cx = side < 0 ? L : R;
      ctx.beginPath();
      const a0 = -Math.PI / 2; // canvas: up
      const a1 = side < 0 ? 0 : Math.PI; // towards the inside
      ctx.arc(X(cx), Y(B), c * S, a0, a1, side > 0);
      ctx.stroke();
      // two small leaves on the diagonal, pointing into the notch
      const dx = -side; // inward x direction
      for (const k of [0.36, 0.62]) {
        const bx = cx + dx * c * k * 0.7071;
        const by = B + c * k * 0.7071;
        leaf(bx, by, -dx * 0.7071, -0.7071, 0.032 * (1.1 - k * 0.5));
      }
      dot(cx + dx * 0.016, B + 0.016, 0.0055);
    }

    // Fleuron under the crown: symmetric scrolls ending in spirals, a falling drop, a dot.
    const fy = h + R - 0.075;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(fy));
      ctx.bezierCurveTo(X(side * 0.04), Y(fy + 0.035), X(side * 0.09), Y(fy + 0.03), X(side * 0.115), Y(fy + 0.0));
      ctx.stroke();
      spiral(side * 0.115, fy - 0.016, 0.016, side);
      leaf(side * 0.05, fy - 0.012, side * 0.8, -0.6, 0.026);
    }
    leaf(0, fy - 0.004, 0, -1, 0.05);
    dot(0, fy + 0.03, 0.0065);

    ctx.restore();
  };

  // soft frosted halo, then the crisp cut
  draw(4.5, 0.28, 2.5);
  draw(1.5, 1, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
