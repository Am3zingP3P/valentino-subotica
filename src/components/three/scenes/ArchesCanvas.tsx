/* eslint-disable react-hooks/immutability -- three.js objects (materials, uniforms, scene, camera) are mutated imperatively by design, only inside effects and useFrame, never during render. */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PALETTE } from "../palette";
import type { Department, SceneRuntimeProps } from "../types";
import { buildMouldingGeometry } from "./lib/archFrame";
import { createWarmEnvironment } from "./lib/environment";
import { createGiltMaterial } from "./lib/materials";
import { damp, usePointerScroll } from "./lib/runtime";
import { ReadySignal, SceneCanvas, useDisposable } from "./lib/SceneCanvas";

/**
 * "Two arches": a plaster wall with two vaulted openings, as in the salon where the saffron front
 * room (men's barbering) opens through an arch onto the lime-green back room (women's salon).
 * Left = men (saffron, a gilded mirror + studded barber chair), right = women (green, hood dryer
 * and the dark wood beam across the vault). `active` lifts that arch's veil, floods it with light
 * and turns the view towards it; the other side dims.
 */

interface Props extends SceneRuntimeProps {
  /** The public `active` prop, renamed so it doesn't collide with the runtime's in-view `active`. */
  side: Department | null;
}

const ARCH_HALF = 0.75;
const ARCH_RECT = 1.45;
const ARCH_X = 1.2;
const WALL_DEPTH = 0.42;
const ROOM_DEPTH = 3.2;
const ROOM_W = 2.25;
const ROOM_H = 3.3;
const FOV = 34;

export default function ArchesCanvas({ side, active, mobile, maxDpr, container, onReady, onError }: Props) {
  return (
    <SceneCanvas
      active={active}
      maxDpr={maxDpr}
      camera={{ fov: FOV, position: [0, 1.25, 7], near: 0.1, far: 60 }}
      exposure={1}
      onError={onError}
    >
      <Arches activeSide={side} mobile={mobile} container={container} onReady={onReady} />
    </SceneCanvas>
  );
}

/* ------------------------------------------------------------------------------------------ */

function archShapePath(path: THREE.Path | THREE.Shape, cx: number, half: number, rect: number) {
  path.moveTo(cx - half, 0);
  path.lineTo(cx - half, rect);
  path.absarc(cx, rect, half, Math.PI, 0, true);
  path.lineTo(cx + half, 0);
  path.lineTo(cx - half, 0);
}

function radialTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // alpha maps read the green channel: draw opaque greyscale, not transparency
  grad.addColorStop(0, "rgb(255,255,255)");
  grad.addColorStop(0.45, "rgb(115,115,115)");
  grad.addColorStop(1, "rgb(0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function veilTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgb(242,242,242)");
  grad.addColorStop(0.6, "rgb(178,178,178)");
  grad.addColorStop(1, "rgb(90,90,90)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function Arches({
  activeSide,
  mobile,
  container,
  onReady,
}: {
  activeSide: Department | null;
  mobile: boolean;
  container: HTMLElement;
  onReady: () => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const pointer = usePointerScroll(container);

  useEffect(() => {
    const env = createWarmEnvironment(gl, { intensity: 0.8 });
    scene.environment = env;
    scene.background = new THREE.Color("#3a2a1e");
    return () => {
      scene.environment = null;
      scene.background = null;
      env.dispose();
    };
  }, [gl, scene]);

  /* ---- static geometry ---- */
  const wall = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-14, -0.5);
    shape.lineTo(14, -0.5);
    shape.lineTo(14, 9);
    shape.lineTo(-14, 9);
    shape.lineTo(-14, -0.5);
    for (const cx of [-ARCH_X, ARCH_X]) {
      const hole = new THREE.Path();
      archShapePath(hole, cx, ARCH_HALF, ARCH_RECT);
      shape.holes.push(hole);
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: WALL_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: mobile ? 2 : 4,
      curveSegments: mobile ? 32 : 56,
    });
    g.translate(0, 0, -WALL_DEPTH);
    return g;
  }, [mobile]);

  // Gilt moulding around each arch (the salon's mirror frames, reused as an architrave).
  const trim = useMemo(() => {
    const g = buildMouldingGeometry({ halfWidth: ARCH_HALF + 0.04, rectHeight: ARCH_RECT }, "low");
    g.scale(1, 1, 0.6);
    return g;
  }, []);

  const floorGeo = useMemo(() => new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(0, 0, 14), []);
  const roomGeo = useMemo(() => new THREE.BoxGeometry(ROOM_W, ROOM_H, ROOM_DEPTH), []);
  const spillGeo = useMemo(() => new THREE.PlaneGeometry(2.2, 1.6).rotateX(-Math.PI / 2), []);
  const veilGeo = useMemo(() => {
    const s = new THREE.Shape();
    archShapePath(s, 0, ARCH_HALF + 0.01, ARCH_RECT);
    const g = new THREE.ShapeGeometry(s, 32);
    // vertical UV for the gradient
    const pos = g.getAttribute("position");
    const uv = g.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5, pos.getY(i) / (ARCH_RECT + ARCH_HALF));
    return g;
  }, []);

  // Props: barber chair (men), hood dryer + beam (women), a small gilded mirror and a sconce glow.
  // Chair parts merged per material (leather / chrome): 2 draw calls per chair.
  const chair = useMemo(() => {
    const seat = new THREE.BoxGeometry(0.62, 0.14, 0.6).translate(0, 0.62, 0);
    const back = new THREE.BoxGeometry(0.6, 0.72, 0.12).translate(0, 1.05, -0.26);
    const armL = new THREE.BoxGeometry(0.07, 0.07, 0.5).translate(-0.34, 0.82, -0.02);
    const armR = armL.clone().translate(0.68, 0, 0);
    const post = new THREE.CylinderGeometry(0.06, 0.08, 0.5, 16).translate(0, 0.3, 0);
    const base = new THREE.CylinderGeometry(0.32, 0.36, 0.05, 32).translate(0, 0.03, 0);
    const ni = (g: THREE.BufferGeometry) => g.toNonIndexed();
    const leatherArms = mergeGeometries([seat, back, armL, armR].map(ni))!;
    const plain = mergeGeometries([seat, back].map(ni))!;
    const metal = mergeGeometries([post, base].map(ni))!;
    [seat, back, armL, armR, post, base].forEach((g) => g.dispose());
    return { leatherArms, plain, metal };
  }, []);
  const dryer = useMemo(() => {
    const dome = new THREE.SphereGeometry(0.3, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1.15, 0.85, 1.15).translate(0, 1.36, -0.02);
    const stand = new THREE.CylinderGeometry(0.025, 0.025, 1.2, 12).translate(0, 0.62, -0.42);
    const foot = new THREE.CylinderGeometry(0.22, 0.24, 0.04, 24).translate(0, 0.02, -0.42);
    // rim around the hood's opening (opening radius 0.3·sin(0.62π)·1.15, at 0.3·cos(0.62π)·0.85 below centre)
    const rim = new THREE.TorusGeometry(0.3 * Math.sin(Math.PI * 0.62) * 1.15, 0.022, 8, 40)
      .rotateX(Math.PI / 2)
      .translate(0, 1.36 + 0.3 * Math.cos(Math.PI * 0.62) * 0.85, -0.02);
    return { dome, stand, foot, rim };
  }, []);
  const beamGeo = useMemo(() => new THREE.BoxGeometry(ROOM_W + 0.2, 0.16, 0.2), []);
  const mirrorGeo = useMemo(() => {
    const g = buildMouldingGeometry({ halfWidth: 0.6, rectHeight: 1.12 }, "low");
    g.scale(0.42, 0.42, 0.42);
    return g;
  }, []);
  const mirrorGlassGeo = useMemo(() => {
    const s = new THREE.Shape();
    archShapePath(s, 0, 0.6 * 0.42, 1.12 * 0.42);
    return new THREE.ShapeGeometry(s, 24);
  }, []);
  const glowGeo = useMemo(() => new THREE.SphereGeometry(0.07, 16, 12), []);
  const sconceArm = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.12, 0),
      new THREE.Vector3(0, -0.02, 0.08),
      new THREE.Vector3(0, -0.04, 0.16),
      new THREE.Vector3(0, 0.04, 0.18),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.012, 8, false);
  }, []);
  const tulip = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      pts.push(new THREE.Vector2(0.02 + 0.085 * Math.sin(t * Math.PI * 0.62) + 0.02 * t * t, t * 0.16));
    }
    const g = new THREE.LatheGeometry(pts, 24);
    // fluted rim
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 0.16;
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      const k = 1 + 0.08 * y * y * Math.cos(a * 8);
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  /* ---- materials ---- */
  const radial = useMemo(() => radialTexture(), []);
  const veilTex = useMemo(() => veilTexture(), []);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e2c48a", roughness: 0.92, metalness: 0, envMapIntensity: 0.3 }), []);
  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c9b69a", roughness: 0.55, metalness: 0, envMapIntensity: 0.5 }), []);
  const gilt = useMemo(() => createGiltMaterial({ roughness: 0.3 }), []);
  const roomMen = useMemo(() => new THREE.MeshStandardMaterial({ color: PALETTE.saffron, roughness: 0.9, side: THREE.BackSide, envMapIntensity: 0.2 }), []);
  const roomWomen = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8fb33a", roughness: 0.9, side: THREE.BackSide, envMapIntensity: 0.2 }), []);
  const leather = useMemo(() => new THREE.MeshStandardMaterial({ color: "#151413", roughness: 0.45, metalness: 0.1 }), []);
  const chrome = useMemo(() => new THREE.MeshStandardMaterial({ color: "#dcdcdc", roughness: 0.2, metalness: 1 }), []);
  const upholstery = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5b4636", roughness: 0.6 }), []);
  const dryerMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8a6a3a", roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }), []);
  const woodMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3b2416", roughness: 0.7 }), []);
  const mirrorGlassMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9c79a", roughness: 0.15, metalness: 0.6, emissive: "#6b5428", emissiveIntensity: 0.4 }), []);
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.3), toneMapped: false }), []);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c9a060", metalness: 1, roughness: 0.35 }), []);
  const tulipMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#fff3df", emissive: "#ffcf8a", emissiveIntensity: 1.6, roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    [],
  );
  const spillMats = useMemo(
    () =>
      [PALETTE.saffron, "#b9d65a"].map(
        (c) =>
          new THREE.MeshBasicMaterial({
            color: c,
            alphaMap: radial,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.3,
          }),
      ),
    [radial],
  );
  const veilMats = useMemo(
    () =>
      ["#ffe3a3", "#e4f0b0"].map(
        (c) => new THREE.MeshBasicMaterial({ color: c, alphaMap: veilTex, transparent: true, depthWrite: false, opacity: 0.35 }),
      ),
    [veilTex],
  );

  useDisposable([
    wall, trim, floorGeo, roomGeo, spillGeo, veilGeo, beamGeo, mirrorGeo, mirrorGlassGeo, glowGeo,
    chair.leatherArms, chair.plain, chair.metal,
    dryer.dome, dryer.stand, dryer.foot, dryer.rim, radial, veilTex, wallMat, floorMat, gilt, roomMen, roomWomen,
    leather, chrome, dryerMat, woodMat, mirrorGlassMat, glowMat, sconceArm, tulip, brass, tulipMat, upholstery, spillMats[0], spillMats[1], veilMats[0], veilMats[1],
  ]);

  /* ---- animation ---- */
  const lights = useRef<Array<THREE.PointLight | null>>([null, null]);
  const glows = useRef<Array<THREE.Mesh | null>>([null, null]);
  const level = useRef([0.5, 0.5]);
  const cam = useRef({ x: 0, z: 0, ry: 0 });
  const activeRef = useRef(activeSide);
  useEffect(() => {
    activeRef.current = activeSide;
  }, [activeSide]);

  useFrame((state, raw) => {
    const dt = Math.min(raw, 1 / 20);
    const t = state.clock.elapsedTime;
    const a = activeRef.current;
    const targets = [a === "men" ? 1 : a === "women" ? 0.15 : 0.5, a === "women" ? 1 : a === "men" ? 0.15 : 0.5];
    for (let i = 0; i < 2; i++) {
      level.current[i] = damp(level.current[i], targets[i], 3.2, dt);
      const l = level.current[i];
      const flicker = 1 + Math.sin(t * 7.1 + i * 2) * 0.01 + Math.sin(t * 2.3 + i) * 0.015;
      const light = lights.current[i];
      if (light) light.intensity = (0.8 + l * 19) * flicker;
      spillMats[i].opacity = 0.03 + l * 0.2;
      veilMats[i].opacity = 0.5 - l * 0.48;
      const glow = glows.current[i];
      if (glow) glow.scale.setScalar(0.7 + l * 0.6);
    }

    // Fit both arches, then lean towards the active one and follow the pointer a little.
    const aspect = size.width / Math.max(size.height, 1);
    const halfFov = THREE.MathUtils.degToRad(FOV / 2);
    const needW = 2 * (ARCH_X + ARCH_HALF) + 1.0;
    const needH = ARCH_RECT + ARCH_HALF + 1.1;
    const dist = Math.max(needH / 2 / Math.tan(halfFov), needW / 2 / (Math.tan(halfFov) * aspect));
    const s = pointer.current;
    const lean = a === "men" ? -1 : a === "women" ? 1 : 0;
    cam.current.x = damp(cam.current.x, lean * 0.28 + (s?.px ?? 0) * 0.12, 2.4, dt);
    cam.current.z = damp(cam.current.z, a ? -0.35 : 0, 2.4, dt);
    camera.position.set(cam.current.x, 1.2 + (s?.py ?? 0) * 0.05, dist + cam.current.z);
    camera.lookAt(cam.current.x * 0.6, 1.05, -1);
  });

  const wallFront = 0;
  return (
    <>
      <hemisphereLight args={["#ffe8c4", "#3a2a1e", 0.35]} />
      <directionalLight position={[2, 5, 6]} intensity={0.3} color="#ffe2b5" />
      {/* tulip-glass sconce between the arches: a warm pool of light on the plaster */}
      <pointLight position={[0, 1.95, 0.55]} intensity={2.6} color="#ffc983" distance={0} decay={2} />
      <group position={[0, 1.72, 0.02]} scale={1.7}>
        <mesh geometry={sconceArm} material={brass} />
        <mesh geometry={tulip} material={tulipMat} position={[0, 0.035, 0.18]} />
      </group>

      <mesh geometry={wall} material={wallMat} />
      <mesh geometry={floorGeo} material={floorMat} />

      {[-1, 1].map((side, i) => {
        const cx = side * ARCH_X;
        const roomZ = -WALL_DEPTH - ROOM_DEPTH / 2;
        return (
          <group key={side}>
            <mesh geometry={trim} material={gilt} position={[cx, 0, wallFront + 0.045]} />
            <mesh geometry={roomGeo} material={i === 0 ? roomMen : roomWomen} position={[cx, ROOM_H / 2 - 0.01, roomZ]} />
            <pointLight
              ref={(l) => {
                lights.current[i] = l;
              }}
              position={[cx, 2.3, -1.6]}
              color={i === 0 ? "#ffc979" : "#f4ffd0"}
              intensity={8}
              distance={0}
              decay={2}
            />
            <mesh geometry={spillGeo} material={spillMats[i]} position={[cx, 0.005, 0.95]} />
            <mesh geometry={veilGeo} material={veilMats[i]} position={[cx, 0, -WALL_DEPTH * 0.5]} />
            <mesh
              ref={(m) => {
                glows.current[i] = m;
              }}
              geometry={glowGeo}
              material={glowMat}
              position={[cx + (i === 0 ? 0.42 : -0.55), 1.7, -WALL_DEPTH - ROOM_DEPTH + 0.12]}
            />
          </group>
        );
      })}

      {/* Men's room: gilded mirror on the back wall + studded barber chair */}
      <group position={[-ARCH_X, 0, -WALL_DEPTH - ROOM_DEPTH + 0.06]}>
        <mesh geometry={mirrorGeo} material={gilt} position={[0, 0.95, 0]} />
        <mesh geometry={mirrorGlassGeo} material={mirrorGlassMat} position={[0, 0.95, 0.005]} />
      </group>
      <group position={[-ARCH_X + 0.05, 0, -2.3]} rotation={[0, 0.5, 0]}>
        <mesh geometry={chair.leatherArms} material={leather} />
        <mesh geometry={chair.metal} material={chrome} />
      </group>

      {/* Women's room: the dark wood beam across the vault + a hood dryer */}
      <mesh geometry={beamGeo} material={woodMat} position={[ARCH_X, ARCH_RECT + 0.12, -WALL_DEPTH - 0.5]} />
      <group position={[ARCH_X + 0.15, 0, -2.4]} rotation={[0, -0.6, 0]}>
        <mesh geometry={dryer.dome} material={dryerMat} />
        <mesh geometry={dryer.stand} material={chrome} />
        <mesh geometry={dryer.foot} material={chrome} />
        <mesh geometry={dryer.rim} material={leather} />
        <group position={[0, 0, -0.08]} scale={0.92}>
          <mesh geometry={chair.plain} material={upholstery} />
          <mesh geometry={chair.metal} material={chrome} />
        </group>
      </group>

      <ReadySignal onReady={onReady} />
    </>
  );
}
