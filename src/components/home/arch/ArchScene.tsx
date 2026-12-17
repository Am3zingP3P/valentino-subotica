/* eslint-disable react-hooks/immutability -- three.js objects (materials, uniforms, camera) are mutated imperatively by design, only inside effects and useFrame, never during render. */
"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DustMotes } from "../../three/scenes/lib/DustMotes";
import { FrameBudget } from "../../three/gates";
import {
  createArchGlowMaterial,
  createFloorPoolMaterial,
  createGlowTexture,
  createHazeTexture,
  createLightConeMaterial,
  createMirrorMaterial,
  createPlasterTextures,
} from "./materials";

/**
 * The arch passage: a dark plaster wall with one tall round-headed opening whose rim glows ember,
 * and through it a hazy, warmly lit back room with an arched mirror and a barber chair. Scroll
 * progress (0 → 1, read from a ref, no React re-renders) dollies the camera through the arch.
 *
 * Loaded with dynamic import() by <ArchPassage> only after the page is interactive and the gates
 * pass, so three.js / R3F never land in the first chunk.
 */

export interface ArchSceneProps {
  progress: { current: number };
  active: boolean;
  mobile: boolean;
  maxDpr: number;
  onReady: () => void;
  onSlow: () => void;
  onError: (error: unknown) => void;
}

/* scene dimensions (metres) */
const R = 1.0; // opening half-width
const H = 2.15; // spring line (top of the straight jambs)
const D = 0.6; // wall thickness
const ROOM_W = 6.4;
const ROOM_H = 3.9;
const ROOM_Z0 = -D;
const ROOM_Z1 = -9.4;
const ROOM_D = ROOM_Z0 - ROOM_Z1;
const MIRROR = { r: 0.62, h: 1.25, base: 0.62, z: ROOM_Z1 + 0.04 };

const INK = new THREE.Color("#0c0b0a");

export default function ArchScene({ progress, active, mobile, maxDpr, onReady, onSlow, onError }: ArchSceneProps) {
  return (
    <Canvas
      dpr={[1, maxDpr]}
      frameloop={active ? "always" : "never"}
      gl={{ antialias: !mobile, alpha: false, stencil: false, depth: true, powerPreference: "high-performance" }}
      camera={{ fov: 38, near: 0.05, far: 40, position: [0, 1.55, 7.8] }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.setClearColor(INK, 1);
        scene.background = INK.clone();
        scene.fog = new THREE.FogExp2("#0d0a08", 0.052);
        gl.domElement.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onError(new Error("WebGL context lost"));
          },
          { once: true },
        );
      }}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <Rig progress={progress} mobile={mobile} />
      <Frontroom />
      <Wall />
      <Backroom mobile={mobile} progress={progress} />
      <DustMotes
        count={mobile ? 90 : 170}
        size={[4.6, 3.4, 9]}
        center={[0, 1.8, -1.2]}
        beamOrigin={[0, 1.7, -8]}
        beamDirection={[0, -0.04, 1]}
        beamRadius={1.25}
        color="#ffcf9e"
        pointSize={mobile ? 34 : 42}
        opacity={0.6}
      />
      <Monitor onReady={onReady} onSlow={onSlow} />
    </Canvas>
  );
}

/* ------------------------------------------------------------------------------------ camera */

const smoothstep01 = (a: number, b: number, v: number) => {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function Rig({ progress, mobile }: { progress: { current: number }; mobile: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const state = useRef({ p: progress.current, px: 0, py: 0, tx: 0, ty: 0 });

  const { posCurve, lookCurve } = useMemo(() => {
    const posCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.5, 8.2),
        new THREE.Vector3(0.18, 1.52, 4.6),
        new THREE.Vector3(0.06, 1.5, 1.2),
        new THREE.Vector3(0, 1.48, -1.2),
        new THREE.Vector3(0, 1.52, -3.0),
      ],
      false,
      "centripetal",
    );
    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.78, 0),
        new THREE.Vector3(0, 1.72, -1.5),
        new THREE.Vector3(0, 1.5, -5),
        new THREE.Vector3(0, 1.32, -8),
        new THREE.Vector3(0, 1.28, -9.4),
      ],
      false,
      "centripetal",
    );
    return { posCurve, lookCurve };
  }, []);

  useEffect(() => {
    if (mobile) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      state.current.tx = (e.clientX / window.innerWidth) * 2 - 1;
      state.current.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [mobile]);

  const pos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    const s = state.current;
    const k = 1 - Math.exp(-5 * Math.min(dt, 0.1));
    s.p += (progress.current - s.p) * k;
    if (Math.abs(progress.current - s.p) < 1e-4) s.p = progress.current;
    s.px += (s.tx - s.px) * (1 - Math.exp(-2.5 * Math.min(dt, 0.1)));
    s.py += (s.ty - s.py) * (1 - Math.exp(-2.5 * Math.min(dt, 0.1)));

    const t = easeInOut(Math.min(1, Math.max(0, s.p)));
    posCurve.getPoint(t, pos);
    lookCurve.getPoint(t, look);
    // composition: on wide screens the arch starts right of centre (the beats sit on the left);
    // on tall screens it sits high (the beats sit below). Both settle as we approach the opening.
    const aspect = size.width / Math.max(size.height, 1);
    const settle = 1 - smoothstep01(0.05, 0.5, t);
    if (aspect > 1.2) {
      const off = Math.min(1.4, 0.55 * aspect);
      pos.x -= off * settle;
      look.x -= off * 0.55 * settle;
    } else {
      look.y -= 0.45 * settle;
    }
    // pointer parallax, fading out while passing through the opening
    const free = 1 - Math.exp(-Math.pow((pos.z - -0.3) / 1.6, 2));
    pos.x += s.px * 0.16 * free;
    pos.y -= s.py * 0.08 * free;
    camera.position.copy(pos);
    camera.lookAt(look);

    // frame the arch on any aspect: portrait screens get a wider lens
    const baseFov = aspect < 0.8 ? 52 : aspect < 1.2 ? 46 : 38;
    const fov = baseFov + 5 * Math.sin(Math.PI * t);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

/* ------------------------------------------------------------------------------- lights */

type Vec3 = [number, number, number];
function Spot({ position, target, ...rest }: { position: Vec3; target: Vec3; angle: number; penumbra: number; intensity: number; distance: number; decay: number; color: string }) {
  const targetObj = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    targetObj.position.set(...target);
    targetObj.updateMatrixWorld();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetObj, ...target]);
  return (
    <>
      <primitive object={targetObj} />
      <spotLight position={position} target={targetObj} {...rest} />
    </>
  );
}

/* ------------------------------------------------------------------------------- front room */

function Frontroom() {
  const textures = useMemo(() => createPlasterTextures(11), []);
  const floorMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: "#16120f",
      roughness: 0.55,
      metalness: 0,
      map: textures.map,
      bumpMap: textures.bump,
      bumpScale: 0.6,
    });
    return m;
  }, [textures]);
  const poolMat = useMemo(() => createFloorPoolMaterial({ radius: R }), []);
  useEffect(
    () => () => {
      textures.map.dispose();
      textures.bump.dispose();
      floorMat.dispose();
      poolMat.dispose();
    },
    [textures, floorMat, poolMat],
  );
  useEffect(() => {
    textures.map.repeat.set(3, 3);
    textures.bump.repeat.set(3, 3);
  }, [textures]);

  return (
    <group>
      {/* floor in front of the wall */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 5]} material={floorMat}>
        <planeGeometry args={[24, 10]} />
      </mesh>
      {/* light spilling through the arch onto the floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, 3]} material={poolMat}>
        <planeGeometry args={[8, 6]} />
      </mesh>
      {/* very low warm fill + a soft wash from above so the plaster reads */}
      <hemisphereLight args={["#3a2a1e", "#0c0b0a", 0.2]} />
      <Spot position={[-2.6, 6.5, 6.5]} target={[0.4, 1.4, 0]} angle={0.55} penumbra={1} intensity={9} distance={22} decay={1.6} color="#b89878" />
    </group>
  );
}

/* ------------------------------------------------------------------------------------- wall */

function archOutline(path: THREE.Path, r: number, h: number, segments = 48) {
  path.moveTo(-r, 0);
  path.lineTo(-r, h);
  // semicircle from left to right over the top
  for (let i = 1; i <= segments; i++) {
    const a = Math.PI - (Math.PI * i) / segments;
    path.lineTo(Math.cos(a) * r, h + Math.sin(a) * r);
  }
  path.lineTo(r, 0);
  path.lineTo(-r, 0);
}

function Wall() {
  const textures = useMemo(() => createPlasterTextures(5), []);
  const { wallGeo, wallMat, glowMat, glowGeo, rimGeo, rimMat } = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-14, -0.5);
    shape.lineTo(14, -0.5);
    shape.lineTo(14, 10);
    shape.lineTo(-14, 10);
    shape.lineTo(-14, -0.5);
    const hole = new THREE.Path();
    archOutline(hole, R, H, 64);
    shape.holes.push(hole);
    const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 64 });
    wallGeo.translate(0, 0, -D);

    const wallMat = new THREE.MeshStandardMaterial({
      color: "#221c17",
      roughness: 0.96,
      metalness: 0,
      map: textures.map,
      bumpMap: textures.bump,
      bumpScale: 1.2,
    });

    const glowGeo = new THREE.PlaneGeometry(12, 9, 1, 1);
    glowGeo.translate(0, 4.5 - 0.02, 0);
    const glowMat = createArchGlowMaterial({ radius: R, spring: H, intensity: 1 });

    // the hidden LED strip: a thin bright line set into the reveal, just behind the face
    const curvePts: THREE.Vector3[] = [];
    const segs = 96;
    curvePts.push(new THREE.Vector3(-R + 0.004, 0, -0.06));
    curvePts.push(new THREE.Vector3(-R + 0.004, H, -0.06));
    for (let i = 1; i < segs; i++) {
      const a = Math.PI - (Math.PI * i) / segs;
      curvePts.push(new THREE.Vector3(Math.cos(a) * (R - 0.004), H + Math.sin(a) * (R - 0.004), -0.06));
    }
    curvePts.push(new THREE.Vector3(R - 0.004, H, -0.06));
    curvePts.push(new THREE.Vector3(R - 0.004, 0, -0.06));
    const rimCurve = new THREE.CatmullRomCurve3(curvePts, false, "catmullrom", 0.02);
    const rimGeo = new THREE.TubeGeometry(rimCurve, 400, 0.011, 6, false);
    const rimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd2a2").multiplyScalar(2.2), toneMapped: false });

    return { wallGeo, wallMat, glowMat, glowGeo, rimGeo, rimMat };
  }, [textures]);

  useEffect(() => {
    textures.map.repeat.set(0.22, 0.22);
    textures.bump.repeat.set(0.22, 0.22);
    return () => {
      [wallGeo, wallMat, glowMat, glowGeo, rimGeo, rimMat, textures.map, textures.bump].forEach((o) => o.dispose());
    };
  }, [textures, wallGeo, wallMat, glowMat, glowGeo, rimGeo, rimMat]);

  const rimBase = useMemo(() => rimMat.color.clone(), [rimMat]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // a slow breath, never a flicker
    glowMat.uniforms.uIntensity.value = 1 + 0.035 * Math.sin(t * 0.9) + 0.015 * Math.sin(t * 2.3);
    // the LED line dims as we pass right beside it (it would read as a hard white stripe)
    const near = Math.min(1, Math.max(0, (state.camera.position.z - 0.4) / 2.2));
    rimMat.color.copy(rimBase).multiplyScalar(0.12 + 0.88 * near);
  });

  return (
    <group>
      <mesh geometry={wallGeo} material={wallMat} />
      <mesh geometry={glowGeo} material={glowMat} position={[0, 0, 0.004]} renderOrder={2} />
      <mesh geometry={rimGeo} material={rimMat} />
      {/* backlight: sits behind the wall, rakes the reveal and spills into the front room */}
      <pointLight position={[0, 1.7, -1.3]} color="#e09a55" intensity={9} distance={7} decay={1.7} />
    </group>
  );
}

/* ---------------------------------------------------------------------------------- back room */

/** Barber-chair backrest: a padded slab with a rounded top, bevelled so it catches rim light. */
function backrestGeometry(width: number, height: number, cornerR: number, depth: number) {
  const w = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w + 0.04, 0);
  shape.lineTo(w - 0.04, 0);
  shape.quadraticCurveTo(w, 0, w, 0.04);
  shape.lineTo(w, height - cornerR);
  shape.absarc(w - cornerR, height - cornerR, cornerR, 0, Math.PI / 2, false);
  shape.lineTo(-w + cornerR, height);
  shape.absarc(-w + cornerR, height - cornerR, cornerR, Math.PI / 2, Math.PI, false);
  shape.lineTo(-w, 0.04);
  shape.quadraticCurveTo(-w, 0, -w + 0.04, 0);
  const bevel = 0.035;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 16,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

function Backroom({ mobile, progress }: { mobile: boolean; progress: { current: number } }) {
  const textures = useMemo(() => createPlasterTextures(23), []);
  const hazeTex = useMemo(() => createHazeTexture(9), []);
  const glowTex = useMemo(() => createGlowTexture(), []);

  const mats = useMemo(() => {
    const wall = new THREE.MeshStandardMaterial({
      color: "#3a2c22",
      roughness: 0.95,
      map: textures.map,
      bumpMap: textures.bump,
      bumpScale: 1,
      side: THREE.BackSide,
    });
    const floor = new THREE.MeshStandardMaterial({ color: "#1c1612", roughness: 0.45, metalness: 0.05 });
    const leather = new THREE.MeshStandardMaterial({ color: "#14110f", roughness: 0.36, metalness: 0 });
    const metal = new THREE.MeshStandardMaterial({ color: "#4a423a", roughness: 0.32, metalness: 0.85 });
    const mirror = createMirrorMaterial({ radius: MIRROR.r, spring: MIRROR.h });
    const shade = new THREE.MeshStandardMaterial({ color: "#14110f", roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb878").multiplyScalar(1.15), toneMapped: false });
    const mirrorGlow = createArchGlowMaterial({ radius: MIRROR.r, spring: MIRROR.h, baseY: MIRROR.base, intensity: 0.9 });
    mirrorGlow.uniforms.uSpread.value = 0.7;
    const cone = createLightConeMaterial();
    const hazeLayers = [0, 1, 2].map(
      () =>
        new THREE.MeshBasicMaterial({
          map: hazeTex,
          color: "#8a5229",
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
    );
    const sconce = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color("#e09a55").multiplyScalar(0.8),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    const plate = new THREE.MeshStandardMaterial({ color: "#2a231d", roughness: 0.5, metalness: 0.6 });
    return { wall, floor, leather, metal, mirror, shade, bulb, mirrorGlow, cone, hazeLayers, sconce, plate };
  }, [textures, hazeTex, glowTex]);

  const geos = useMemo(() => {
    const room = new THREE.BoxGeometry(ROOM_W, ROOM_H, ROOM_D);
    // remove nothing: the front face sits inside the wall thickness and is hidden by it
    const mirrorShape = new THREE.Shape();
    archOutline(mirrorShape, MIRROR.r, MIRROR.h, 48);
    const mirror = new THREE.ShapeGeometry(mirrorShape, 48);
    const mirrorGlowPlane = new THREE.PlaneGeometry(5, 4);
    mirrorGlowPlane.translate(0, 2, 0);
    const cone = new THREE.ConeGeometry(0.95, 3.0, 40, 1, true);
    const shade = new THREE.ConeGeometry(0.26, 0.24, 32, 1, true);
    const seat = new RoundedBoxGeometry(0.66, 0.17, 0.6, 4, 0.075);
    const skirt = new RoundedBoxGeometry(0.54, 0.12, 0.48, 2, 0.03);
    const back = backrestGeometry(0.62, 0.8, 0.24, 0.13);
    const head = new RoundedBoxGeometry(0.4, 0.17, 0.12, 4, 0.075);
    const arm = new RoundedBoxGeometry(0.12, 0.09, 0.6, 3, 0.04);
    const strut = new RoundedBoxGeometry(0.035, 0.2, 0.05, 1, 0.012);
    const foot = new RoundedBoxGeometry(0.5, 0.035, 0.2, 2, 0.015);
    const base = new THREE.CylinderGeometry(0.36, 0.38, 0.05, 48);
    const column = new THREE.CylinderGeometry(0.085, 0.1, 0.36, 24);
    const post = new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8);
    const cord = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
    const bulb = new THREE.SphereGeometry(0.06, 16, 12);
    const haze = new THREE.PlaneGeometry(7, 4);
    const plate = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 24);
    const sconceBulb = new THREE.SphereGeometry(0.035, 12, 8);
    const wash = new THREE.PlaneGeometry(0.75, 1.5);
    return { plate, sconceBulb, wash, room, mirror, mirrorGlowPlane, cone, shade, seat, skirt, back, head, arm, strut, foot, base, column, post, cord, bulb, haze };
  }, []);

  useEffect(() => {
    textures.map.repeat.set(1.4, 1.4);
    textures.bump.repeat.set(1.4, 1.4);
    return () => {
      Object.values(mats).forEach((m) => (Array.isArray(m) ? m.forEach((x) => x.dispose()) : m.dispose()));
      Object.values(geos).forEach((g) => g.dispose());
      [textures.map, textures.bump, hazeTex, glowTex].forEach((t) => t.dispose());
    };
  }, [mats, geos, textures, hazeTex, glowTex]);

  const lampZ = MIRROR.z + 1.25;
  const hazeRefs = useRef<Array<THREE.Mesh | null>>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const camZ = state.camera.position.z;
    hazeRefs.current.forEach((m, i) => {
      if (!m) return;
      m.position.x = Math.sin(t * 0.05 + i * 2.1) * 0.6;
      m.rotation.z = Math.sin(t * 0.03 + i) * 0.08;
      // fade a layer out as the camera nears it, gone once we're past it
      const dz = camZ - m.position.z;
      const f = dz <= 0 ? 0 : Math.min(1, Math.max(0, (dz - 0.6) / 2.4));
      mats.hazeLayers[i].opacity = 0.3 * f * f;
      m.visible = f > 0.001;
    });
    // the destination: the mirror's glow warms as the camera arrives
    const p = Math.min(1, Math.max(0, progress.current));
    mats.mirrorGlow.uniforms.uIntensity.value = 0.5 + 0.3 * p * p + 0.03 * Math.sin(t * 1.1);
    // the light cone thins out as we walk under it, so it never veils the view
    const coneFade = Math.min(1, Math.max(0, (camZ - lampZ - 1.2) / 2.6));
    mats.cone.uniforms.uIntensity.value = (0.1 + 0.015 * Math.sin(t * 0.7)) * (0.45 + 0.55 * coneFade);
  });

  const zMid = (ROOM_Z0 + ROOM_Z1) / 2;
  const lampY = 3.05;
  const chairZ = MIRROR.z + 1.35;

  return (
    <group>
      {/* room shell */}
      <mesh geometry={geos.room} material={mats.wall} position={[0, ROOM_H / 2, zMid]} />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, zMid]} material={mats.floor}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
      </mesh>

      {/* arched mirror on the back wall, backlit like the front arch */}
      <mesh geometry={geos.mirror} material={mats.mirror} position={[0, MIRROR.base, MIRROR.z]} />
      <mesh geometry={geos.mirrorGlowPlane} material={mats.mirrorGlow} position={[0, 0, MIRROR.z + 0.005]} renderOrder={2} />
      {/* two low lights behind the chair, either side: they rim its edges against the mirror */}
      <pointLight position={[-0.95, 1.55, MIRROR.z + 0.55]} color="#e09a55" intensity={2.2} distance={4} decay={1.6} />
      <pointLight position={[0.95, 1.55, MIRROR.z + 0.55]} color="#e09a55" intensity={2.2} distance={4} decay={1.6} />

      {/* barber chair, back to us, facing the mirror */}
      <group position={[0, 0, chairZ]}>
        <mesh geometry={geos.base} material={mats.metal} position={[0, 0.025, 0]} />
        <mesh geometry={geos.column} material={mats.metal} position={[0, 0.23, 0]} />
        <mesh geometry={geos.skirt} material={mats.metal} position={[0, 0.44, 0]} />
        <mesh geometry={geos.seat} material={mats.leather} position={[0, 0.56, 0]} />
        <group position={[0, 0.62, 0.27]} rotation-x={0.16}>
          <mesh geometry={geos.back} material={mats.leather} />
          <mesh geometry={geos.post} material={mats.metal} position={[0, 0.86, 0]} />
          <mesh geometry={geos.head} material={mats.leather} position={[0, 0.97, 0.01]} />
        </group>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.39, 0, 0]}>
            <mesh geometry={geos.arm} material={mats.leather} position={[0, 0.8, -0.02]} />
            <mesh geometry={geos.strut} material={mats.metal} position={[0, 0.66, -0.22]} />
            <mesh geometry={geos.strut} material={mats.metal} position={[0, 0.66, 0.16]} />
          </group>
        ))}
        <mesh geometry={geos.foot} material={mats.metal} position={[0, 0.17, -0.46]} rotation-x={-0.25} />
      </group>

      {/* pendant lamp with a soft light cone */}
      <group position={[0, lampY, lampZ]}>
        <mesh geometry={geos.cord} material={mats.shade} position={[0, (ROOM_H - lampY) / 2, 0]} scale={[1, ROOM_H - lampY, 1]} />
        <mesh geometry={geos.shade} material={mats.shade} position={[0, 0.02, 0]} />
        <mesh geometry={geos.bulb} material={mats.bulb} position={[0, -0.07, 0]} />
        <mesh geometry={geos.cone} material={mats.cone} position={[0, -1.5, 0]} renderOrder={3} />
      </group>
      <Spot position={[0, lampY - 0.05, lampZ]} target={[0, 0, lampZ]} angle={0.55} penumbra={0.85} intensity={22} distance={7} decay={1.5} color="#ffb877" />

      {/* wall sconces (a small brass plate + glow, no real lights) */}
      {[-1, 1].flatMap((side) =>
        [-3.2, -6.6].map((z) => (
          <group key={`${side}${z}`} position={[side * (ROOM_W / 2 - 0.02), 2.15, z]}>
            <mesh geometry={geos.plate} material={mats.plate} rotation-z={Math.PI / 2} />
            <mesh geometry={geos.sconceBulb} material={mats.bulb} position={[-side * 0.07, 0, 0]} />
            {/* up/down wash on the plaster */}
            <mesh geometry={geos.wash} material={mats.sconce} position={[-side * 0.012, 0, 0]} rotation-y={(side * -Math.PI) / 2} />
          </group>
        )),
      )}

      {/* haze layers */}
      {(mobile ? [-3.4, -6.2] : [-2.4, -4.4, -6.6]).map((z, i) => (
        <mesh
          key={z}
          ref={(m) => {
            hazeRefs.current[i] = m;
          }}
          geometry={geos.haze}
          material={mats.hazeLayers[i]}
          position={[0, 1.7, z]}
          renderOrder={4}
        />
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------------------- ready + budget */

function Monitor({ onReady, onSlow }: { onReady: () => void; onSlow: () => void }) {
  const frames = useRef(0);
  const budget = useMemo(() => new FrameBudget(20, 2000, 60), []);
  const done = useRef(false);
  useFrame((_, dt) => {
    frames.current += 1;
    if (frames.current === 3) onReady();
    if (!done.current && budget.tick(dt * 1000)) {
      done.current = true;
      onSlow();
    }
  });
  return null;
}
