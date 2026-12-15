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

    // Notched corners (quarter circles bowing into the glass) + curl + dot.
    for (const side of [-1, 1] as const) {
      const cx = side < 0 ? L : R;
      ctx.beginPath();
      // centre on the corner, from the side line end to the bottom line end
      const a0 = -Math.PI / 2; // canvas: up
      const a1 = side < 0 ? 0 : Math.PI; // towards the inside
      ctx.arc(X(cx), Y(B), c * S, a0, a1, side > 0);
      ctx.stroke();

      // small curl tucked into the notch
      const kx = cx - side * 0.045;
      const ky = B + 0.045;
      ctx.beginPath();
      ctx.arc(X(kx), Y(ky), 0.017 * S, 0, Math.PI * 1.6, side > 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(cx + side * -0.012), Y(B + 0.012), 0.006 * S, 0, Math.PI * 2);
      ctx.fill();

      // leaf sprig pointing diagonally into the glass from the notch apex
      const ax = cx + side * -c * 0.7071;
      const ay = B + c * 0.7071;
      const tx = ax + side * -0.05;
      const ty = ay + 0.05;
      ctx.beginPath();
      ctx.moveTo(X(ax), Y(ay));
      ctx.quadraticCurveTo(X(ax + side * -0.04), Y(ay + 0.008), X(tx), Y(ty));
      ctx.quadraticCurveTo(X(ax + side * -0.008), Y(ay + 0.04), X(ax), Y(ay));
      ctx.stroke();
    }

    // Fleuron under the crown: mirrored S-scrolls and a falling drop.
    const fy = h + R - 0.07;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(fy + 0.02));
      ctx.bezierCurveTo(X(side * 0.05), Y(fy + 0.05), X(side * 0.1), Y(fy + 0.0), X(side * 0.13), Y(fy - 0.03));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(side * 0.145), Y(fy - 0.018), 0.018 * S, Math.PI * 0.2, Math.PI * 1.7, side < 0);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(X(0), Y(fy + 0.02));
    ctx.quadraticCurveTo(X(0.022), Y(fy - 0.03), X(0), Y(fy - 0.06));
    ctx.quadraticCurveTo(X(-0.022), Y(fy - 0.03), X(0), Y(fy + 0.02));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(0), Y(fy + 0.045), 0.007 * S, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // soft frosted halo, then the crisp cut
  draw(5.5, 0.35, 3);
  draw(2.0, 1, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
