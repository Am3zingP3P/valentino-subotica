 
import * as THREE from "three";

/**
 * Procedural textures and shader materials for the arch passage. No external assets: everything is
 * drawn into canvases or computed in shaders.
 */

/** Deterministic PRNG so every visit renders the same plaster. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mottled lime-plaster: soft blotches at several scales plus fine grit. Returned as a colour map
 * (sRGB, mid-grey around 0.5 so the material colour sets the tone) and a bump map (linear).
 */
export function createPlasterTextures(seed = 7, size = 512) {
  const rand = mulberry(seed);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(128,128,128)";
  g.fillRect(0, 0, size, size);

  // blotches, wrapped so the texture tiles
  const blot = (x: number, y: number, r: number, light: boolean, a: number) => {
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cy + r < 0 || cx - r > size || cy - r > size) continue;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        const v = light ? 255 : 0;
        grad.addColorStop(0, `rgba(${v},${v},${v},${a})`);
        grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
  };
  for (let i = 0; i < 70; i++) blot(rand() * size, rand() * size, 60 + rand() * 120, rand() > 0.5, 0.07);
  for (let i = 0; i < 500; i++) blot(rand() * size, rand() * size, 6 + rand() * 30, rand() > 0.5, 0.06);
  for (let i = 0; i < 1400; i++) blot(rand() * size, rand() * size, 1.5 + rand() * 4, rand() > 0.45, 0.12);

  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 14;
    d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, d[i] + n));
  }
  g.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(c);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

/** Soft cloud sprite for haze layers (alpha in the grey value; use with additive blending). */
export function createHazeTexture(seed = 3, size = 256) {
  const rand = mulberry(seed);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const x = size * (0.15 + 0.7 * rand());
    const y = size * (0.2 + 0.6 * rand());
    const r = size * (0.08 + 0.22 * rand());
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${0.05 + 0.08 * rand()})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // fade the edges so planes never show a border
  const edge = g.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.5);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = edge;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Radial glow sprite (white centre → black), for additive point glows. */
export function createGlowTexture(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgb(255,255,255)");
  grad.addColorStop(0.12, "rgb(190,190,190)");
  grad.addColorStop(0.4, "rgb(50,50,50)");
  grad.addColorStop(1, "rgb(0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const DITHER = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
`;

/**
 * The arch rim glow: drawn on a plane lying on the wall face, around an arch-shaped opening
 * (half-width R, straight sides up to H, semicircular head). Signed distance to the opening →
 * three exponential falloffs (wide ember wash, warm core, hot hairline at the edge). Nothing is
 * drawn inside the opening, so the room behind shows through.
 */
export function createArchGlowMaterial(opts: { radius: number; spring: number; baseY?: number; intensity?: number }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uR: { value: opts.radius },
      uH: { value: opts.spring },
      uBaseY: { value: opts.baseY ?? 0 },
      uIntensity: { value: opts.intensity ?? 1 },
      uOuter: { value: new THREE.Color("#c97b36") },
      uCore: { value: new THREE.Color("#e09a55") },
      uHot: { value: new THREE.Color("#ffd9ad") },
      uSpread: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uR;
      uniform float uH;
      uniform float uBaseY;
      uniform float uIntensity;
      uniform float uSpread;
      uniform vec3 uOuter;
      uniform vec3 uCore;
      uniform vec3 uHot;
      varying vec2 vPos;
      ${DITHER}
      float sdArch(vec2 p) {
        vec2 q = abs(p - vec2(0.0, uH * 0.5)) - vec2(uR, uH * 0.5);
        float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float circ = length(p - vec2(0.0, uH)) - uR;
        return min(box, circ);
      }
      void main() {
        vec2 p = vPos - vec2(0.0, uBaseY);
        float d = sdArch(p);
        if (d < 0.0) discard;
        float floorFade = smoothstep(-0.02, 0.35, p.y);
        float wash = exp(-d * 2.1 / uSpread) * 0.16;
        float core = exp(-d * 8.5 / uSpread) * 0.62;
        float hot = exp(-d * 55.0) * 1.6;
        vec3 col = uOuter * wash + uCore * core + uHot * hot;
        col *= uIntensity * floorFade;
        col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Light spilling through the opening onto the front floor: an arch-wide pool that fans out and fades. */
export function createFloorPoolMaterial(opts: { radius: number }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uR: { value: opts.radius },
      uIntensity: { value: 1 },
      uColor: { value: new THREE.Color("#c97b36") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vPos = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uR;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vPos;
      ${DITHER}
      void main() {
        float z = vPos.y;
        float w = uR * 0.95 + max(z, 0.0) * 0.42;
        float across = exp(-pow(abs(vPos.x) / w, 2.6) * 1.6);
        float along = exp(-max(z, 0.0) * 0.5) * smoothstep(-0.05, 0.2, z);
        vec3 col = uColor * across * along * 0.5 * uIntensity;
        col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Soft volumetric cone under a pendant lamp: bright core, faint edges, fades towards the floor. */
export function createLightConeMaterial(color = "#e09a55") {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: 0.28 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewV;
      varying float vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewV = normalize(-mv.xyz);
        vV = uv.y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      varying float vV;
      ${DITHER}
      void main() {
        float facing = abs(dot(normalize(vNormalV), normalize(vViewV)));
        float a = pow(facing, 2.2) * mix(0.08, 1.0, pow(vV, 1.6)) * uIntensity;
        vec3 col = uColor * a + (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Dark arched mirror glass: unlit, a faint warm reflection of the lit room rising from the bottom
 * and a soft vertical sheen, so a dark object in front of it reads as a silhouette.
 */
export function createMirrorMaterial(opts: { radius: number; spring: number }) {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      uR: { value: opts.radius },
      uH: { value: opts.spring },
      uWarm: { value: new THREE.Color("#c97b36") },
      uDark: { value: new THREE.Color("#0b0908") },
      uIntensity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uR;
      uniform float uH;
      uniform vec3 uWarm;
      uniform vec3 uDark;
      uniform float uIntensity;
      varying vec2 vPos;
      ${DITHER}
      void main() {
        float top = uH + uR;
        float y = vPos.y / top;
        // reflected lamp light: a soft vertical glow, strongest a little below the middle
        float glow = exp(-pow((y - 0.42) / 0.38, 2.0)) * exp(-pow(vPos.x / (uR * 0.85), 2.0));
        // the edge darkens a touch, like a bevel
        float sheen = 0.5 + 0.5 * smoothstep(uR, 0.0, abs(vPos.x));
        vec3 col = uDark + uWarm * (0.07 * glow * uIntensity) * sheen;
        col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}
