import * as THREE from "three";

/**
 * Procedural arch-topped picture-frame moulding: a 2D cross-section (profile) swept along the
 * sight edge of the opening. Coordinates: frame in the XY plane, front faces +Z, opening bottom
 * at y = 0, centred on x = 0.
 */

export interface ArchSpec {
  /** Half width of the glass opening (= arch radius). */
  halfWidth: number;
  /** Height of the straight sides of the opening. */
  rectHeight: number;
}

interface ProfilePoint {
  u: number; // outward offset from the sight edge
  z: number; // relief height above the back plane
  ao: number; // baked occlusion / burnish (multiplies the gilt colour)
}

const PEARL_U = 0.077;
const PEARL_Z = 0.058;
export const PEARL_RADIUS = 0.0105;
export const FRAME_DEPTH = 0.094;

/** Gilded moulding, inner → outer: sight bead, cove, pearl channel, main torus, step, ovolo. */
function buildProfile(): ProfilePoint[][] {
  // Each inner array is one smooth segment; segment ends are hard creases (duplicated vertices).
  const segs: ProfilePoint[][] = [];
  const line = (a: ProfilePoint, b: ProfilePoint) => segs.push([a, b]);
  const curve = (n: number, f: (t: number) => ProfilePoint) => {
    const pts: ProfilePoint[] = [];
    for (let i = 0; i <= n; i++) pts.push(f(i / n));
    segs.push(pts);
  };

  // 1. sight wall (faces the glass)
  line({ u: 0, z: 0, ao: 0.45 }, { u: 0, z: 0.028, ao: 0.62 });
  // 2. sight bead (half round)
  curve(8, (t) => {
    const a = Math.PI * (1 - t);
    return { u: 0.011 + 0.011 * Math.cos(a), z: 0.028 + 0.011 * Math.sin(a), ao: 0.78 + 0.22 * Math.sin(a) };
  });
  // 3. fillet
  line({ u: 0.022, z: 0.028, ao: 0.55 }, { u: 0.027, z: 0.028, ao: 0.5 });
  // 4. cove (concave scoop rising outward)
  curve(8, (t) => {
    const a = (Math.PI / 2) * t;
    return { u: 0.027 + 0.035 * Math.sin(a), z: 0.058 - 0.03 * Math.cos(a), ao: 0.5 + 0.38 * t };
  });
  // 5. pearl channel (recessed, darker so the pearls pop)
  line({ u: 0.062, z: 0.058, ao: 0.55 }, { u: 0.092, z: 0.058, ao: 0.55 });
  // 6. small step up
  line({ u: 0.092, z: 0.058, ao: 0.5 }, { u: 0.094, z: 0.064, ao: 0.7 });
  // 7. main torus (the burnished crown of the frame)
  curve(14, (t) => {
    const a = Math.PI * (1 - t);
    const s = Math.sin(a);
    return { u: 0.123 + 0.029 * Math.cos(a), z: 0.064 + 0.03 * s, ao: 0.72 + 0.28 * s };
  });
  // 8. drop + outer ovolo
  line({ u: 0.152, z: 0.064, ao: 0.62 }, { u: 0.152, z: 0.054, ao: 0.55 });
  curve(6, (t) => {
    const a = (Math.PI / 2) * t;
    return { u: 0.152 + 0.018 * Math.sin(a), z: 0.034 + 0.02 * Math.cos(a), ao: 0.95 - 0.25 * t };
  });
  // 9. outer side wall
  line({ u: 0.17, z: 0.034, ao: 0.6 }, { u: 0.17, z: 0, ao: 0.35 });
  return segs;
}

interface PathSample {
  x: number;
  y: number;
  /** Offset vector for u = 1 (unit normal, or the miter vector at the bottom corners). */
  ox: number;
  oy: number;
}

/** Two runs: the straight bottom, and the U (right side → arch → left side). Both CCW. */
function samplePath(spec: ArchSpec, arcSegments: number, sideSegments: number, bottomSegments: number): PathSample[][] {
  const { halfWidth: w, rectHeight: h } = spec;
  const bottom: PathSample[] = [];
  for (let i = 0; i <= bottomSegments; i++) {
    const t = i / bottomSegments;
    const end = i === 0 ? -1 : i === bottomSegments ? 1 : 0;
    bottom.push({ x: -w + 2 * w * t, y: 0, ox: end, oy: -1 });
  }
  const u: PathSample[] = [];
  for (let i = 0; i <= sideSegments; i++) {
    const t = i / sideSegments;
    u.push({ x: w, y: h * t, ox: 1, oy: i === 0 ? -1 : 0 });
  }
  for (let i = 1; i <= arcSegments; i++) {
    const a = (Math.PI * i) / arcSegments;
    const c = Math.cos(a);
    const s = Math.sin(a);
    u.push({ x: w * c, y: h + w * s, ox: c, oy: s });
  }
  for (let i = 1; i <= sideSegments; i++) {
    const t = i / sideSegments;
    u.push({ x: -w, y: h * (1 - t), ox: -1, oy: i === sideSegments ? -1 : 0 });
  }
  return [bottom, u];
}

/** Hash noise along the path: subtle wear in the gilding so it doesn't look machine-made. */
function wear(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  const n1 = s - Math.floor(s);
  return 0.5 + 0.5 * Math.sin(x * 9.0 + y * 7.0) * 0.6 + (n1 - 0.5) * 0.25;
}

export function buildMouldingGeometry(spec: ArchSpec, quality: "high" | "low" = "high"): THREE.BufferGeometry {
  const profile = buildProfile();
  const flat: ProfilePoint[] = profile.flat(); // segment ends duplicated → hard creases
  const runs = samplePath(spec, quality === "high" ? 96 : 56, quality === "high" ? 24 : 12, quality === "high" ? 24 : 12);

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const K = flat.length;
  let base = 0;

  for (const run of runs) {
    for (const s of run) {
      const w = wear(s.x, s.y);
      for (const p of flat) {
        positions.push(s.x + s.ox * p.u, s.y + s.oy * p.u, p.z);
        // Burnished crowns stay bright; recesses darker; gentle wear variation along the path.
        const ao = p.ao * (0.94 + 0.06 * w);
        colors.push(ao, ao, ao);
      }
    }
    for (let i = 0; i < run.length - 1; i++) {
      for (let k = 0; k < K - 1; k++) {
        const a = base + i * K + k;
        const b = base + i * K + k + 1;
        const c = base + (i + 1) * K + k;
        const d = base + (i + 1) * K + k + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    base += run.length * K;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Positions of the pearl beads in the channel, evenly spaced by arc length. */
export function buildPearlPositions(spec: ArchSpec, spacing = 0.0255): Float32Array {
  const runs = samplePath(spec, 128, 8, 8);
  // Offset polyline at the pearl channel, as one closed loop (bottom then U; skip duplicate joints).
  const pts: THREE.Vector2[] = [];
  runs.forEach((run, r) =>
    run.forEach((s, i) => {
      if (r === 1 && i === 0) return;
      pts.push(new THREE.Vector2(s.x + s.ox * PEARL_U, s.y + s.oy * PEARL_U));
    }),
  );
  // Close the loop back to the first point (bottom-left corner)
  pts.push(pts[0].clone());

  const lengths = [0];
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = lengths[lengths.length - 1];
  const count = Math.floor(total / spacing);
  const step = total / count;
  const out = new Float32Array(count * 3);
  let seg = 1;
  for (let n = 0; n < count; n++) {
    const d = n * step + step / 2;
    while (seg < lengths.length - 1 && lengths[seg] < d) seg++;
    const t = (d - lengths[seg - 1]) / Math.max(lengths[seg] - lengths[seg - 1], 1e-6);
    const p = pts[seg - 1].clone().lerp(pts[seg], t);
    out[n * 3] = p.x;
    out[n * 3 + 1] = p.y;
    out[n * 3 + 2] = PEARL_Z + PEARL_RADIUS * 0.72;
  }
  return out;
}

/** The glass: the opening shape, slightly oversized so its edge hides under the sight bead. */
export function buildGlassGeometry(spec: ArchSpec, overlap = 0.012): THREE.BufferGeometry {
  const { halfWidth: w, rectHeight: h } = spec;
  const W = w + overlap;
  const shape = new THREE.Shape();
  shape.moveTo(-W, -overlap);
  shape.lineTo(W, -overlap);
  shape.lineTo(W, h);
  shape.absarc(0, h, W, 0, Math.PI, false);
  shape.lineTo(-W, -overlap);
  const geometry = new THREE.ShapeGeometry(shape, 48);
  // UVs in "opening space": (0,0) bottom-left, (1,1) top of the arch; used by the photo + SDF.
  const pos = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w) / (2 * w), pos.getY(i) / (h + w));
  }
  uv.needsUpdate = true;
  return geometry;
}

/** A shallow, ribbed scallop shell (the crest over the arch). Front-facing fan, base at origin. */
export function buildShellGeometry(radius = 0.16, ribs = 9, depth = 0.034): THREE.BufferGeometry {
  const radial = 10;
  const around = ribs * 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const a0 = 0.12 * Math.PI;
  const a1 = 0.88 * Math.PI;
  for (let i = 0; i <= radial; i++) {
    const r = i / radial;
    for (let j = 0; j <= around; j++) {
      const t = j / around;
      const a = a0 + (a1 - a0) * t;
      const rib = Math.cos(t * ribs * Math.PI * 2);
      // scalloped rim: each rib bulges the outline a little
      const R = radius * (0.9 + 0.1 * (0.5 + 0.5 * rib)) * (0.92 + 0.08 * Math.sin(Math.PI * t));
      const x = Math.cos(a) * R * r;
      const y = Math.sin(a) * R * r * 0.92;
      const dome = Math.sin(Math.PI * Math.min(1, r * 1.05)) ** 0.6;
      const z = depth * (dome * (0.72 + 0.28 * rib * r) + 0.15 * (1 - r));
      positions.push(x, y, z);
      const ao = 0.6 + 0.4 * (0.5 + 0.5 * rib) * (0.4 + 0.6 * r);
      colors.push(ao, ao, ao);
    }
  }
  const row = around + 1;
  for (let i = 0; i < radial; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
