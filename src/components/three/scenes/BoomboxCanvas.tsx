/* eslint-disable react-hooks/immutability -- three.js objects (materials, uniforms, scene, camera) are mutated imperatively by design, only inside effects and useFrame, never during render. */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SceneRuntimeProps } from "../types";
import { createWarmEnvironment } from "./lib/environment";
import { createChromeMaterial } from "./lib/materials";
import { damp, usePointerScroll } from "./lib/runtime";
import { ReadySignal, SceneCanvas, useDisposable } from "./lib/SceneCanvas";

/**
 * The salon's vintage cassette boombox (it still sits on its wooden shelf above the chairs):
 * silver body, two woofers + tweeters, tuner window, cassette deck with turning reels, piano keys,
 * chrome handle and a telescopic antenna. Low-poly, ~12 draw calls, transparent canvas.
 * Turns slowly; when hovered it "plays": woofers pump, reels speed up, the tuner lamp glows.
 */

const BODY_W = 2.4;
const BODY_H = 1.25;
const BODY_D = 0.46;
const FRONT = BODY_D / 2 + 0.04; // front face incl. bevel
const WOOFER_X = 0.79;
const WOOFER_Y = -0.1;
const WOOFER_R = 0.34;
const FOV = 30;

export default function BoomboxCanvas({ active, mobile, maxDpr, container, onReady, onError }: SceneRuntimeProps) {
  return (
    <SceneCanvas
      active={active}
      maxDpr={maxDpr}
      alpha
      camera={{ fov: FOV, position: [0, 0.3, 8], near: 0.1, far: 40 }}
      exposure={1.05}
      onError={onError}
    >
      <Boombox mobile={mobile} container={container} onReady={onReady} />
    </SceneCanvas>
  );
}

function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Lathe profile → speaker cone facing +Z, apex inward. */
function coneGeometry(r: number, depth: number, segments: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const rr = THREE.MathUtils.lerp(r, r * 0.22, t);
    const z = -depth * Math.pow(t, 0.75);
    pts.push(new THREE.Vector2(rr, z));
  }
  const g = new THREE.LatheGeometry(pts, segments);
  g.rotateX(Math.PI / 2); // lathe Y axis → Z
  // dust cap
  const cap = new THREE.SphereGeometry(r * 0.24, segments, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).translate(0, 0, -depth);
  const merged = mergeGeometries([g.toNonIndexed(), cap.toNonIndexed()]);
  g.dispose();
  cap.dispose();
  return merged ?? new THREE.BufferGeometry();
}

function tunerTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, "#2a1a0c");
  grad.addColorStop(1, "#140c06");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 96);
  g.strokeStyle = "rgba(255,214,150,0.85)";
  g.fillStyle = "rgba(255,214,150,0.85)";
  for (let row = 0; row < 3; row++) {
    const y = 24 + row * 24;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(24, y);
    g.lineTo(488, y);
    g.stroke();
    for (let i = 0; i <= 40; i++) {
      const x = 24 + (464 * i) / 40;
      const long = i % 5 === 0;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - (long ? 9 : 4));
      g.stroke();
    }
  }
  // needle
  g.fillStyle = "#ff5a1f";
  g.fillRect(300, 8, 4, 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 32, 0, 128, 32, 128);
  // alpha map = green channel: white = shadow, black = none
  grad.addColorStop(0, "rgb(230,230,230)");
  grad.addColorStop(0.5, "rgb(90,90,90)");
  grad.addColorStop(1, "rgb(0,0,0)");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 64);
  g.setTransform(1, 0, 0, 0.25, 0, 24);
  g.fillStyle = grad;
  g.fillRect(0, -96, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function Boombox({ mobile, container, onReady }: { mobile: boolean; container: HTMLElement; onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const pointer = usePointerScroll(container);
  const seg = mobile ? 24 : 40;

  useEffect(() => {
    const env = createWarmEnvironment(gl, { intensity: 1.1, warmth: 0.3 });
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);

  /* ---- geometry, merged per material ---- */
  const geo = useMemo(() => {
    const bodyShape = roundedRect(BODY_W, BODY_H, 0.12);
    for (const sx of [-1, 1]) {
      const w = new THREE.Path();
      w.absarc(sx * WOOFER_X, WOOFER_Y, WOOFER_R, 0, Math.PI * 2, true);
      bodyShape.holes.push(w);
      const tw = new THREE.Path();
      tw.absarc(sx * WOOFER_X, 0.42, 0.095, 0, Math.PI * 2, true);
      bodyShape.holes.push(tw);
    }
    const deck = new THREE.Path();
    deck.moveTo(-0.32, -0.26);
    deck.lineTo(-0.32, 0.15);
    deck.lineTo(0.32, 0.15);
    deck.lineTo(0.32, -0.26);
    deck.lineTo(-0.32, -0.26);
    bodyShape.holes.push(deck);
    const body = new THREE.ExtrudeGeometry(bodyShape, {
      depth: BODY_D,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: mobile ? 16 : 24,
    }).translate(0, 0, -BODY_D / 2);

    const chromeParts: THREE.BufferGeometry[] = [];
    const darkParts: THREE.BufferGeometry[] = [];

    for (const sx of [-1, 1]) {
      const x = sx * WOOFER_X;
      chromeParts.push(new THREE.TorusGeometry(WOOFER_R + 0.035, 0.025, 8, seg).translate(x, WOOFER_Y, FRONT));
      darkParts.push(new THREE.TorusGeometry(WOOFER_R - 0.01, 0.022, 6, seg).translate(x, WOOFER_Y, FRONT - 0.03));
      darkParts.push(new THREE.CircleGeometry(WOOFER_R + 0.02, seg).translate(x, WOOFER_Y, FRONT - 0.14));
      // tweeter
      chromeParts.push(new THREE.TorusGeometry(0.1, 0.014, 6, seg).translate(x, 0.42, FRONT));
      darkParts.push(new THREE.CircleGeometry(0.1, seg).translate(x, 0.42, FRONT - 0.06));
      darkParts.push(new THREE.SphereGeometry(0.055, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.6).translate(x, 0.42, FRONT - 0.06));
      // feet
      darkParts.push(new THREE.BoxGeometry(0.22, 0.06, 0.3).translate(sx * 0.9, -BODY_H / 2 - 0.06, 0));
      // handle mounts
      chromeParts.push(new THREE.CylinderGeometry(0.05, 0.06, 0.09, 12).translate(sx * 0.82, BODY_H / 2 + 0.07, -0.02));
    }
    // cassette well back plate + buttons
    darkParts.push(new THREE.BoxGeometry(0.66, 0.44, 0.02).translate(0, -0.055, FRONT - 0.2));
    for (let i = 0; i < 6; i++) {
      const k = new THREE.BoxGeometry(0.085, 0.035, 0.16).translate(-0.27 + i * 0.108, BODY_H / 2 + 0.055, -0.03);
      (i % 2 ? darkParts : chromeParts).push(k);
    }
    // knobs + tuner bezel
    chromeParts.push(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 16).rotateX(Math.PI / 2).translate(-0.29, -0.43, FRONT + 0.02));
    chromeParts.push(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 16).rotateX(Math.PI / 2).translate(0.29, -0.43, FRONT + 0.02));
    chromeParts.push(new THREE.BoxGeometry(0.76, 0.2, 0.015).translate(0, 0.38, FRONT - 0.003));
    // handle
    const handlePath = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.82, BODY_H / 2 + 0.08, -0.02),
        new THREE.Vector3(-0.78, BODY_H / 2 + 0.34, -0.02),
        new THREE.Vector3(-0.55, BODY_H / 2 + 0.42, -0.02),
        new THREE.Vector3(0.55, BODY_H / 2 + 0.42, -0.02),
        new THREE.Vector3(0.78, BODY_H / 2 + 0.34, -0.02),
        new THREE.Vector3(0.82, BODY_H / 2 + 0.08, -0.02),
      ],
      false,
      "centripetal",
    );
    chromeParts.push(new THREE.TubeGeometry(handlePath, 48, 0.038, 10, false));
    // antenna: three telescopic sections, tilted, ball tip
    const lens = [0.45, 0.45, 0.42];
    const radii = [0.022, 0.016, 0.011];
    let y = 0;
    const parts: THREE.BufferGeometry[] = [];
    lens.forEach((l, i) => {
      parts.push(new THREE.CylinderGeometry(radii[i], radii[i], l, 8).translate(0, y + l / 2, 0));
      y += l - 0.02;
    });
    parts.push(new THREE.SphereGeometry(0.028, 10, 8).translate(0, y, 0));
    parts.push(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10).translate(0, 0, 0));
    const ant = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    parts.forEach((p) => p.dispose());
    ant.rotateZ(-0.16).translate(1.02, BODY_H / 2 + 0.02, -0.12);
    chromeParts.push(ant);

    const toNI = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
    const strip = (g: THREE.BufferGeometry) => {
      // keep only position + normal so every part can merge
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", g.getAttribute("position"));
      out.setAttribute("normal", g.getAttribute("normal"));
      return out;
    };
    const chrome = mergeGeometries(chromeParts.map((g) => strip(toNI(g))))!;
    const dark = mergeGeometries(darkParts.map((g) => strip(toNI(g))))!;
    chromeParts.forEach((g) => g.dispose());
    darkParts.forEach((g) => g.dispose());

    const cone = coneGeometry(WOOFER_R - 0.03, 0.12, seg);
    const tunerGlass = new THREE.PlaneGeometry(0.68, 0.13);
    const door = new THREE.PlaneGeometry(0.66, 0.43);
    const cassette = new THREE.BoxGeometry(0.56, 0.32, 0.04);
    const label = new THREE.PlaneGeometry(0.5, 0.12);
    // reel: hub with six spokes
    const reelParts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.045, 0.012, 6, 20)];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      reelParts.push(new THREE.BoxGeometry(0.012, 0.04, 0.012).translate(0, 0.022, 0).rotateZ(a));
    }
    const reel = mergeGeometries(reelParts.map((g) => strip(toNI(g))))!;
    reelParts.forEach((g) => g.dispose());
    const led = new THREE.SphereGeometry(0.022, 10, 8);
    const shadow = new THREE.PlaneGeometry(2.9, 0.8).rotateX(-Math.PI / 2);
    return { body, chrome, dark, cone, tunerGlass, door, cassette, label, reel, led, shadow };
  }, [seg, mobile]);

  /* ---- materials ---- */
  const tunerTex = useMemo(() => tunerTexture(), []);
  const shadowTex = useMemo(() => shadowTexture(), []);
  const mat = useMemo(
    () => ({
      silver: new THREE.MeshStandardMaterial({ color: "#cfd1d2", metalness: 0.55, roughness: 0.38, envMapIntensity: 1.0 }),
      chrome: createChromeMaterial(),
      dark: new THREE.MeshStandardMaterial({ color: "#151515", metalness: 0.2, roughness: 0.55 }),
      cone: new THREE.MeshStandardMaterial({ color: "#1b1a19", metalness: 0, roughness: 0.82, side: THREE.DoubleSide }),
      tuner: new THREE.MeshStandardMaterial({ map: tunerTex, emissiveMap: tunerTex, emissive: "#ffb766", emissiveIntensity: 0.35, roughness: 0.25, metalness: 0 }),
      door: new THREE.MeshStandardMaterial({ color: "#2a1a0e", transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2, envMapIntensity: 1.4 }),
      cassette: new THREE.MeshStandardMaterial({ color: "#2b2622", roughness: 0.5 }),
      label: new THREE.MeshStandardMaterial({ color: "#efe1c0", roughness: 0.7 }),
      reel: new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.4 }),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.12, 0.04), toneMapped: false }),
      shadow: new THREE.MeshBasicMaterial({ color: "#2a1a10", alphaMap: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
    }),
    [tunerTex, shadowTex],
  );

  useDisposable([
    geo.body, geo.chrome, geo.dark, geo.cone, geo.tunerGlass, geo.door, geo.cassette, geo.label, geo.reel, geo.led, geo.shadow,
    tunerTex, shadowTex, mat.silver, mat.chrome, mat.dark, mat.cone, mat.tuner, mat.door, mat.cassette, mat.label, mat.reel, mat.led, mat.shadow,
  ]);

  /* ---- animation ---- */
  const root = useRef<THREE.Group>(null);
  const model = useRef<THREE.Group>(null);
  const cones = useRef<Array<THREE.Mesh | null>>([null, null]);
  const reels = useRef<Array<THREE.Mesh | null>>([null, null]);
  const st = useRef({ play: 0, ry: 0, rx: 0, spin: 0 });
  const ledColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, raw) => {
    const dt = Math.min(raw, 1 / 20);
    const t = state.clock.elapsedTime;
    const s = pointer.current;
    const m = st.current;
    const hovering = !!s?.hover;
    m.play = damp(m.play, hovering ? 1 : 0, hovering ? 5 : 2, dt);

    // fit the boombox (with handle + antenna) into the container
    const aspect = size.width / Math.max(size.height, 1);
    const halfFov = THREE.MathUtils.degToRad(FOV / 2);
    const needW = BODY_W + 0.9;
    const needH = BODY_H + 2.15;
    const dist = Math.max(needH / 2 / Math.tan(halfFov), needW / 2 / (Math.tan(halfFov) * aspect));
    state.camera.position.set(0, 0.62, dist);
    state.camera.lookAt(0, 0.5, 0);

    const idleTurn = Math.sin(t * 0.32) * 0.42;
    m.ry = damp(m.ry, hovering ? (s?.px ?? 0) * 0.35 : idleTurn, 2.2, dt);
    m.rx = damp(m.rx, hovering ? -(s?.py ?? 0) * 0.12 + 0.05 : 0.06, 2.2, dt);
    const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.9)), 6);
    if (root.current) {
      root.current.rotation.set(m.rx, m.ry, 0);
      root.current.position.y = Math.sin(t * 0.8) * 0.03 + beat * 0.025 * m.play;
    }
    if (model.current) model.current.scale.setScalar(1 + m.play * 0.03);
    cones.current.forEach((c) => c && (c.scale.z = 1 - beat * 0.45 * m.play + Math.sin(t * 9) * 0.04 * m.play));
    m.spin += dt * (0.9 + m.play * 4.5);
    reels.current.forEach((r) => r && (r.rotation.z = -m.spin));
    mat.tuner.emissiveIntensity = 0.35 + m.play * 0.9;
    ledColor.setRGB(0.6 + m.play * 3.2, 0.12 + m.play * 0.6, 0.04 + m.play * 0.1);
    mat.led.color.copy(ledColor);
  });

  return (
    <>
      <hemisphereLight args={["#fff1dc", "#3b2a1c", 0.5]} />
      <directionalLight position={[-3, 4, 5]} intensity={1.6} color="#fff0dc" />
      <directionalLight position={[4, 1, -2]} intensity={0.6} color="#ffd59a" />
      <mesh geometry={geo.shadow} material={mat.shadow} position={[0, -BODY_H / 2 - 0.1, 0]} />
      <group ref={root}>
        <group ref={model}>
          <mesh geometry={geo.body} material={mat.silver} />
          <mesh geometry={geo.chrome} material={mat.chrome} />
          <mesh geometry={geo.dark} material={mat.dark} />
          {[-1, 1].map((sx, i) => (
            <mesh
              key={sx}
              ref={(c) => {
                cones.current[i] = c;
              }}
              geometry={geo.cone}
              material={mat.cone}
              position={[sx * WOOFER_X, WOOFER_Y, FRONT - 0.03]}
            />
          ))}
          <mesh geometry={geo.tunerGlass} material={mat.tuner} position={[0, 0.38, FRONT + 0.006]} />
          <mesh geometry={geo.cassette} material={mat.cassette} position={[0, -0.06, FRONT - 0.12]} />
          <mesh geometry={geo.label} material={mat.label} position={[0, 0.02, FRONT - 0.098]} />
          {[-0.14, 0.14].map((x, i) => (
            <mesh
              key={x}
              ref={(r) => {
                reels.current[i] = r;
              }}
              geometry={geo.reel}
              material={mat.reel}
              position={[x, -0.1, FRONT - 0.095]}
            />
          ))}
          <mesh geometry={geo.door} material={mat.door} position={[0, -0.055, FRONT - 0.03]} />
          <mesh geometry={geo.led} material={mat.led} position={[0, -0.43, FRONT + 0.01]} />
        </group>
      </group>
      <ReadySignal onReady={onReady} />
    </>
  );
}
