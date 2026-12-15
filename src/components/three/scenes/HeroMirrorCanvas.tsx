/* eslint-disable react-hooks/immutability -- three.js objects (materials, uniforms, scene, camera) are mutated imperatively by design, only inside effects and useFrame, never during render. */
import { useFrame, useThree } from "@react-three/fiber";
import { getImageProps } from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { HERO_BACKDROP, HERO_PHOTO_FOCUS } from "../palette";
import {
  MIRROR_FIT,
  MIRROR_GEOMETRY,
  MIRROR_OUTER,
  type HeroMirrorVariant,
  type MirrorImage,
  type SceneRuntimeProps,
} from "../types";
import {
  PEARL_RADIUS,
  buildGlassGeometry,
  buildMouldingGeometry,
  buildPearlPositions,
  buildShellGeometry,
  type ArchSpec,
} from "./lib/archFrame";
import { DustMotes } from "./lib/DustMotes";
import { createWarmEnvironment } from "./lib/environment";
import { createEtchedMask } from "./lib/etchedMask";
import { createGiltMaterial } from "./lib/materials";
import { damp, usePointerScroll, type PointerScrollState } from "./lib/runtime";
import { ReadySignal, SceneCanvas, useDisposable } from "./lib/SceneCanvas";

const SPEC: ArchSpec = {
  halfWidth: MIRROR_GEOMETRY.openingWidth / 2,
  rectHeight: MIRROR_GEOMETRY.openingRectHeight,
};
const CAMERA_Z = 7.2;
const FOV = 30;

interface Props extends SceneRuntimeProps {
  image: MirrorImage;
  variant: HeroMirrorVariant;
}

export default function HeroMirrorCanvas({ image, variant, active, mobile, maxDpr, container, onReady, onError }: Props) {
  return (
    <SceneCanvas
      active={active}
      maxDpr={maxDpr}
      camera={{ fov: FOV, position: [0, 0, CAMERA_Z], near: 0.1, far: 40 }}
      exposure={1.0}
      onError={onError}
    >
      <HeroScene image={image} variant={variant} mobile={mobile} container={container} onReady={onReady} onError={onError} />
    </SceneCanvas>
  );
}

/* ------------------------------------------------------------------------------------------ */

/** Optimised URL from the Next image pipeline (AVIF/WebP), falling back to the raw file. */
function textureUrls(image: MirrorImage, mobile: boolean): string[] {
  const width = mobile ? 828 : 1200;
  try {
    const { props } = getImageProps({
      src: image.src,
      width,
      height: Math.round((width * image.height) / image.width),
      alt: "",
      quality: 75,
    });
    const first = props.srcSet?.split(",")[0]?.trim().split(" ")[0];
    const url = first || props.src;
    return url && url !== image.src ? [url, image.src] : [image.src];
  } catch {
    return [image.src];
  }
}

function usePhotoTexture(image: MirrorImage, mobile: boolean, onError: (e: unknown) => void) {
  const gl = useThree((s) => s.gl);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    const urls = textureUrls(image, mobile);
    const tryLoad = (i: number) => {
      loader.load(
        urls[i],
        (tex) => {
          if (cancelled) return tex.dispose();
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.generateMipmaps = true;
          loaded = tex;
          setTexture(tex);
        },
        undefined,
        (err) => {
          if (cancelled) return;
          if (i + 1 < urls.length) tryLoad(i + 1);
          else onError(err);
        },
      );
    };
    tryLoad(0);
    return () => {
      cancelled = true;
      loaded?.dispose();
    };
  }, [image, mobile, gl, onError]);
  return texture;
}

/* ------------------------------------------------------------------------------------------ */

function HeroScene({
  image,
  variant,
  mobile,
  container,
  onReady,
  onError,
}: {
  image: MirrorImage;
  variant: HeroMirrorVariant;
  mobile: boolean;
  container: HTMLElement;
  onReady: () => void;
  onError: (e: unknown) => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const pointer = usePointerScroll(container);
  const photo = usePhotoTexture(image, mobile, onError);

  // Environment (gilt reflections), built once.
  useEffect(() => {
    const env = createWarmEnvironment(gl, { size: 256 });
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);

  // Fit: same rule as the CSS fallback (fraction of container height / width).
  const fit = MIRROR_FIT[variant];
  const visH = 2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const aspect = size.width / Math.max(size.height, 1);
  const visW = visH * aspect;
  const scale = Math.min((fit.height * visH) / MIRROR_OUTER.height, (fit.width * visW) / MIRROR_OUTER.width);

  // The lamp beam enters from the top-left corner of the view, towards the mirror.
  const beamOrigin: [number, number, number] = [-visW * 0.55, visH * 0.62, 0.6];
  const beamDirection: [number, number, number] = [0.62, -0.72, -0.2];

  const compact = variant === "compact";
  const moteCount = compact ? (mobile ? 50 : 90) : mobile ? 110 : 220;

  return (
    <>
      <Backdrop />
      <directionalLight position={[-3, 4, 5]} intensity={0.9} color="#ffe0b3" />
      <directionalLight position={[4, -1, 3]} intensity={0.2} color="#ffe9cc" />
      <Mirror scale={scale} photo={photo} image={image} pointer={pointer} compact={compact} mobile={mobile} />
      <DustMotes
        count={moteCount}
        size={[visW * 1.15, visH * 1.1, 3.4]}
        center={[0, 0, 0.6]}
        beamOrigin={beamOrigin}
        beamDirection={beamDirection}
        beamRadius={visH * 0.32}
        pointSize={mobile ? 30 : 36}
        color="#ffcf8f"
        opacity={0.9}
      />
      <ReadySignal when={!!photo} onReady={onReady} />
    </>
  );
}

/* ------------------------------------------------------------------------------------------ */

const backdropVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

// Same radial gradient as heroBackdropCss() (computed in sRGB like CSS), plus a soft lamp shaft,
// a vignette and fine animated grain (also kills banding).
const backdropFragment = /* glsl */ `
  uniform vec2 uCenter;
  uniform vec2 uRadius;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  uniform vec4 uStops;
  uniform float uTime;
  uniform vec2 uRes;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    vec2 p = vec2(vUv.x, 1.0 - vUv.y); // CSS space: y from top
    float t = length((p - uCenter) / uRadius);
    vec3 c = t < uStops.y ? mix(uC0, uC1, clamp((t - uStops.x) / (uStops.y - uStops.x), 0.0, 1.0))
      : t < uStops.z ? mix(uC1, uC2, (t - uStops.y) / (uStops.z - uStops.y))
      : mix(uC2, uC3, clamp((t - uStops.z) / (uStops.w - uStops.z), 0.0, 1.0));

    // lamp shaft from the top-left corner
    vec2 q = vec2(vUv.x * uRes.x / uRes.y, vUv.y);
    vec2 o = vec2(-0.05, 1.08);
    vec2 dir = normalize(vec2(0.78, -0.62));
    vec2 rel = q - o;
    float along = dot(rel, dir);
    float perp = length(rel - along * dir);
    float shaft = exp(-pow(perp / (0.16 + along * 0.22), 2.0)) * smoothstep(0.0, 0.25, along) * (1.0 - smoothstep(0.6, 1.6, along));
    c += vec3(1.0, 0.78, 0.45) * shaft * 0.07;

    // grain
    float g = hash(gl_FragCoord.xy + fract(uTime * 0.37) * 91.0) - 0.5;
    c += g * 0.018;
    gl_FragColor = vec4(c, 1.0);
  }
`;

function Backdrop() {
  const size = useThree((s) => s.size);
  const material = useMemo(() => {
    const stops = HERO_BACKDROP.stops;
    // Raw sRGB components, output untouched: identical maths to the CSS gradient.
    const srgb = (hex: string) => {
      const n = parseInt(hex.replace("#", ""), 16);
      return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    };
    return new THREE.ShaderMaterial({
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uCenter: { value: new THREE.Vector2(...HERO_BACKDROP.center) },
        uRadius: { value: new THREE.Vector2(...HERO_BACKDROP.radius) },
        uC0: { value: srgb(stops[0][1]) },
        uC1: { value: srgb(stops[1][1]) },
        uC2: { value: srgb(stops[2][1]) },
        uC3: { value: srgb(stops[3][1]) },
        uStops: { value: new THREE.Vector4(stops[0][0], stops[1][0], stops[2][0], stops[3][0]) },
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2(1, 1) },
      },
    });
  }, []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  useDisposable([material, geometry]);
  useEffect(() => {
    (material.uniforms.uRes.value as THREE.Vector2).set(size.width, size.height);
  }, [size, material]);
  useFrame((s) => {
    material.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return <mesh geometry={geometry} material={material} renderOrder={-10} frustumCulled={false} />;
}

/* ------------------------------------------------------------------------------------------ */

const glassVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    // view vector in the mirror's local frame (uniform scale → transpose = inverse rotation)
    vView = transpose(mat3(modelMatrix)) * (cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const glassFragment = /* glsl */ `
  uniform sampler2D uPhoto;
  uniform sampler2D uEtch;
  uniform float uHasPhoto;
  uniform vec2 uCoverScale;
  uniform vec2 uCoverOffset;
  uniform vec2 uOpening;   // (half width, rect height)
  uniform float uDepth;
  uniform float uSheen;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vView;

  float archSDF(vec2 p) {
    float w = uOpening.x;
    float h = uOpening.y;
    float d = min(w - abs(p.x), p.y);
    if (p.y > h) d = min(w - length(p - vec2(0.0, h)), p.y);
    return d;
  }

  void main() {
    vec3 V = normalize(vView);
    vec2 span = vec2(2.0 * uOpening.x, uOpening.y + uOpening.x);
    vec2 p = vec2((vUv.x - 0.5) * span.x, vUv.y * span.y);
    float d = archSDF(p);

    // Bevelled glass edge: a narrow band that refracts towards the centre and catches light.
    float bevelW = 0.026;
    float bevel = 1.0 - smoothstep(0.0, bevelW, d);
    vec2 toCentre = normalize(vec2(0.0, span.y * 0.45) - p + 1e-4);

    // The reflected room sits deeper than the glass: parallax by view angle.
    vec2 par = -V.xy / max(V.z, 0.35) * uDepth;
    vec2 uv = vUv + (par + toCentre * bevel * 0.035) / span;
    vec2 puv = uv * uCoverScale + uCoverOffset;
    vec3 photo = texture2D(uPhoto, puv).rgb;
    photo = mix(vec3(0.16, 0.11, 0.07), photo, uHasPhoto);

    // Antique silvering: a touch of warmth, slightly lower contrast.
    float l = dot(photo, vec3(0.2126, 0.7152, 0.0722));
    photo = mix(vec3(l), photo, 1.04) * vec3(1.0, 0.97, 0.9);
    photo = pow(photo, vec3(1.08)) * 0.97; // a little denser, like an old silvered glass

    // Shadow of the frame lip + soft vignette (darker towards the upper-left where the lamp is blocked).
    float vig = smoothstep(0.0, 0.2, d);
    float dir = 0.5 + 0.5 * dot(normalize(p - vec2(0.0, span.y * 0.45) + 1e-4), normalize(vec2(-0.6, 0.8)));
    photo *= mix(0.42 + 0.18 * (1.0 - dir), 1.0, vig);

    vec3 col = photo;

    // Etched ornament (on the glass surface, so no parallax): frosted, catches the warm light.
    float etch = texture2D(uEtch, vUv).r;
    vec3 frost = vec3(1.0, 0.93, 0.8);
    col = mix(col, frost * 0.8, etch * 0.34);

    // Bevel: brighter, slightly milky, with a crisp highlight on its inner edge.
    float edgeLine = exp(-pow((d - bevelW) / 0.0035, 2.0));
    col = mix(col, col * 1.08 + vec3(0.02, 0.016, 0.01), bevel * 0.7);
    col += vec3(1.0, 0.9, 0.72) * edgeLine * (0.1 + 0.18 * dir);

    // Lamp sheen sweeping across the glass (driven by pointer / scroll / time).
    vec2 sv = vUv - 0.5;
    float s = dot(sv, normalize(vec2(1.0, -0.85))) - uSheen;
    float band = exp(-s * s / 0.003) * 0.07 + exp(-s * s / 0.04) * 0.035;
    col += vec3(1.0, 0.9, 0.74) * band;

    // Fresnel: glass reflects more at grazing angles.
    col += vec3(0.85, 0.72, 0.55) * pow(1.0 - clamp(V.z, 0.0, 1.0), 4.0) * 0.18;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const shadowFragment = /* glsl */ `
  uniform vec2 uOpening;
  uniform float uBlur;
  varying vec2 vUv;
  float archSDF(vec2 p) {
    float w = uOpening.x;
    float h = uOpening.y;
    float d = min(w - abs(p.x), p.y);
    if (p.y > h) d = min(w - length(p - vec2(0.0, h)), p.y);
    return d;
  }
  void main() {
    vec2 span = vec2(2.0 * uOpening.x, uOpening.y + uOpening.x);
    // plane is 1.5x the outer frame, centred: map uv → frame space with margins
    vec2 p = (vUv - 0.5) * span * 1.5 + vec2(0.0, span.y * 0.5);
    float d = archSDF(p);
    float a = smoothstep(-uBlur, uBlur * 0.6, d);
    gl_FragColor = vec4(0.06, 0.035, 0.02, a * 0.5);
  }
`;

function Mirror({
  scale,
  photo,
  image,
  pointer,
  compact,
  mobile,
}: {
  scale: number;
  photo: THREE.Texture | null;
  image: MirrorImage;
  pointer: React.RefObject<PointerScrollState>;
  compact: boolean;
  mobile: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef({ rx: 0.035, ry: compact ? -0.12 : -0.2, y: 0, sheen: -0.12 });

  const { w, h, band } = { w: SPEC.halfWidth, h: SPEC.rectHeight, band: MIRROR_GEOMETRY.band };
  const centreY = (h + w) / 2; // centre of the outer frame (bottom band ↔ top band symmetric)

  const moulding = useMemo(() => buildMouldingGeometry(SPEC, mobile ? "low" : "high"), [mobile]);
  const glass = useMemo(() => buildGlassGeometry(SPEC), []);
  const shell = useMemo(() => buildShellGeometry(0.15, 9, 0.032), []);
  const etch = useMemo(() => createEtchedMask(SPEC, mobile ? 640 : 896), [mobile]);
  const gilt = useMemo(() => createGiltMaterial(), []);
  const pearlMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#f7da9c", metalness: 1, roughness: 0.2, envMapIntensity: 1.4 }),
    [],
  );
  const pearls = useMemo(() => {
    const positions = buildPearlPositions(SPEC);
    const geo = new THREE.IcosahedronGeometry(PEARL_RADIUS, mobile ? 1 : 2);
    const mesh = new THREE.InstancedMesh(geo, pearlMat, positions.length / 3);
    const m = new THREE.Matrix4();
    for (let i = 0; i < positions.length / 3; i++) {
      m.makeTranslation(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }, [pearlMat, mobile]);

  const shadowGeo = useMemo(() => new THREE.PlaneGeometry(2 * (w + band) * 1.5, (h + w + 2 * band) * 1.5), [w, h, band]);
  const shadowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: glassVertex,
        fragmentShader: shadowFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uOpening: { value: new THREE.Vector2(w + band, h) },
          uBlur: { value: 0.28 },
        },
      }),
    [w, h, band],
  );

  const glassMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: glassVertex,
        fragmentShader: glassFragment,
        uniforms: {
          uPhoto: { value: null },
          uEtch: { value: null },
          uHasPhoto: { value: 0 },
          uCoverScale: { value: new THREE.Vector2(1, 1) },
          uCoverOffset: { value: new THREE.Vector2(0, 0) },
          uOpening: { value: new THREE.Vector2(SPEC.halfWidth, SPEC.rectHeight) },
          uDepth: { value: 0.11 },
          uSheen: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  useDisposable([moulding, glass, shell, etch, gilt, pearlMat, shadowGeo, shadowMat, glassMat]);
  useEffect(
    () => () => {
      pearls.geometry.dispose();
      pearls.dispose();
    },
    [pearls],
  );

  // Photo + cover fit (same focus as the CSS object-position), with headroom for the parallax.
  useEffect(() => {
    const u = glassMat.uniforms;
    u.uEtch.value = etch;
    u.uPhoto.value = photo;
    u.uHasPhoto.value = photo ? 1 : 0;
    const openingAspect = (2 * SPEC.halfWidth) / (SPEC.rectHeight + SPEC.halfWidth);
    const imageAspect = image.width / image.height;
    const zoom = 0.9; // < 1 → zoomed in, leaves margin for parallax / bevel refraction
    let sx = 1;
    let sy = 1;
    if (imageAspect > openingAspect) sx = openingAspect / imageAspect;
    else sy = imageAspect / openingAspect;
    sx *= zoom;
    sy *= zoom;
    const fx = HERO_PHOTO_FOCUS[0];
    const fy = 1 - HERO_PHOTO_FOCUS[1]; // texture v is bottom-up
    (u.uCoverScale.value as THREE.Vector2).set(sx, sy);
    (u.uCoverOffset.value as THREE.Vector2).set((1 - sx) * fx, (1 - sy) * fy);
  }, [glassMat, etch, photo, image.width, image.height]);

  const baseRy = compact ? -0.12 : -0.2;
  const baseRx = 0.035;

  useFrame((state, rawDelta) => {
    const g = group.current;
    const s = pointer.current;
    if (!g || !s) return;
    const dt = Math.min(rawDelta, 1 / 20);
    const t = state.clock.elapsedTime;
    const idle = performance.now() - s.lastMove > 2600;
    const px = idle ? 0 : s.px;
    const py = idle ? 0 : s.py;
    const scroll = THREE.MathUtils.clamp(s.scroll, -1, 1.2);
    const m = motion.current;

    const targetRy = baseRy + px * 0.16 + Math.sin(t * 0.37) * 0.025;
    const targetRx = baseRx - py * 0.1 + Math.max(scroll, 0) * 0.32 + Math.sin(t * 0.29 + 1.3) * 0.018;
    const targetY = -Math.max(scroll, 0) * 0.35 + Math.sin(t * 0.55) * 0.025;
    m.ry = damp(m.ry, targetRy, 2.6, dt);
    m.rx = damp(m.rx, targetRx, 2.6, dt);
    m.y = damp(m.y, targetY, 2.2, dt);
    m.sheen = damp(m.sheen, -0.12 + px * 0.28 - py * 0.1 + scroll * 0.5 + Math.sin(t * 0.21) * 0.08, 2.0, dt);

    g.rotation.set(m.rx, m.ry, Math.sin(t * 0.23) * 0.006);
    g.position.y = m.y;
    glassMat.uniforms.uSheen.value = m.sheen;
    glassMat.uniforms.uTime.value = t;
  });

  return (
    <group ref={group} scale={scale}>
      <group position={[0, -centreY, 0]}>
        {/* soft shadow on the (imaginary) wall behind, parallax-shifts as the mirror turns */}
        <mesh geometry={shadowGeo} material={shadowMat} position={[0.06, centreY - 0.08, -0.45]} renderOrder={-5} />
        <mesh geometry={glass} material={glassMat} position={[0, 0, 0.006]} />
        <mesh geometry={moulding} material={gilt} />
        <primitive object={pearls} />
        <mesh geometry={shell} material={gilt} position={[0, h + w + band * 0.62, FRAME_FRONT]} />
      </group>
    </group>
  );
}

const FRAME_FRONT = 0.062;
