/* eslint-disable react-hooks/immutability -- three.js objects (materials, uniforms, scene, camera) are mutated imperatively by design, only inside effects and useFrame, never during render. */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Dust motes drifting through the lamp beam: one draw call, all motion on the GPU (no per-frame
 * CPU work besides a uniform). Motes outside the beam stay nearly invisible, inside they glint.
 */
export interface DustMotesProps {
  count: number;
  /** Box the motes live in (world units, centred on `center`). */
  size: [number, number, number];
  center?: [number, number, number];
  /** Beam: a point on the axis and a direction (world space), and its soft radius. */
  beamOrigin?: [number, number, number];
  beamDirection?: [number, number, number];
  beamRadius?: number;
  color?: THREE.ColorRepresentation;
  /** Base sprite size in px at distance 1 (scaled by DPR). */
  pointSize?: number;
  opacity?: number;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform vec3 uBoxSize;
  uniform vec3 uCenter;
  uniform vec3 uBeamOrigin;
  uniform vec3 uBeamDir;
  uniform float uBeamRadius;
  attribute vec4 aSeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime;
    // slow rise + lazy sideways swirl, wrapped inside the box
    p.y += t * (0.025 + 0.035 * aSeed.x);
    p.x += sin(t * (0.13 + 0.2 * aSeed.y) + aSeed.z * 6.2831) * 0.18;
    p.z += cos(t * (0.11 + 0.17 * aSeed.x) + aSeed.w * 6.2831) * 0.14;
    p = mod(p - uCenter + 0.5 * uBoxSize, uBoxSize) - 0.5 * uBoxSize + uCenter;

    vec4 world = modelMatrix * vec4(p, 1.0);
    // distance to the beam axis → light
    vec3 rel = world.xyz - uBeamOrigin;
    float along = dot(rel, uBeamDir);
    float dist = length(rel - along * uBeamDir);
    float beam = exp(-pow(dist / uBeamRadius, 2.0)) * smoothstep(-0.5, 1.5, along);
    float twinkle = 0.55 + 0.45 * sin(t * (0.8 + 1.7 * aSeed.y) + aSeed.x * 40.0);
    // fade near the box edges so wrapping is invisible
    vec3 q = abs(p - uCenter) / (0.5 * uBoxSize);
    float edge = 1.0 - smoothstep(0.75, 1.0, max(max(q.x, q.y), q.z));
    vAlpha = (0.06 + 0.94 * beam) * twinkle * edge;

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    float size = uSize * (0.45 + 1.1 * aSeed.w * aSeed.w);
    gl_PointSize = size * uPixelRatio / max(-mv.z, 0.1);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    float a = smoothstep(0.5, 0.0, r);
    a = a * a;
    gl_FragColor = vec4(uColor * a * vAlpha * uOpacity, 1.0);
  }
`;

export function DustMotes({
  count,
  size,
  center = [0, 0, 0],
  beamOrigin = [-2.5, 3, 1.5],
  beamDirection = [0.62, -0.7, -0.35],
  beamRadius = 0.9,
  color = "#ffd8a0",
  pointSize = 34,
  opacity = 1,
}: DustMotesProps) {
  const dpr = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    // deterministic pseudo-random so every visit looks the same
    let s = 1234567;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = center[0] + (rand() - 0.5) * size[0];
      pos[i * 3 + 1] = center[1] + (rand() - 0.5) * size[1];
      pos[i * 3 + 2] = center[2] + (rand() - 0.5) * size[2];
      seed.set([rand(), rand(), rand(), rand()], i * 4);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), Math.hypot(...size));
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, size[0], size[1], size[2], center[0], center[1], center[2]]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uSize: { value: pointSize },
          uBoxSize: { value: new THREE.Vector3(...size) },
          uCenter: { value: new THREE.Vector3(...center) },
          uBeamOrigin: { value: new THREE.Vector3(...beamOrigin) },
          uBeamDir: { value: new THREE.Vector3(...beamDirection).normalize() },
          uBeamRadius: { value: beamRadius },
          uColor: { value: new THREE.Color(color) },
          uOpacity: { value: opacity },
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const u = material.uniforms;
    u.uPixelRatio.value = dpr;
    u.uOpacity.value = opacity;
    u.uSize.value = pointSize;
    u.uBeamRadius.value = beamRadius;
    (u.uBeamOrigin.value as THREE.Vector3).set(...beamOrigin);
    (u.uBeamDir.value as THREE.Vector3).set(...beamDirection).normalize();
    (u.uColor.value as THREE.Color).set(color);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dpr, material, opacity, pointSize, beamRadius, color, ...beamOrigin, ...beamDirection]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
