import * as THREE from "three";

/**
 * A warm, high-contrast "lamp-lit salon" environment, rendered once into a PMREM from a tiny
 * procedural scene (no HDR download). Gilt only reads as gold when it has bright warm highlights
 * AND dark areas to reflect, so the room is mostly espresso with a few hot light sources:
 *  - a large warm softbox (the window / ceiling glow) up-left
 *  - two tulip-glass sconce bulbs (small, very hot: the sparkle on the beads)
 *  - a saffron wall band behind the viewer (warm mid-tone reflections)
 *  - a thin cool-cream rim strip on the right (a crisp edge on the frame)
 */
export function createWarmEnvironment(
  renderer: THREE.WebGLRenderer,
  options: { intensity?: number; size?: number } = {},
): THREE.Texture {
  const { intensity = 1, size = 256 } = options;
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  const add = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, scale: number, setup: (m: THREE.Mesh) => void) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(scale * intensity);
    const mesh = new THREE.Mesh(geometry, material);
    setup(mesh);
    scene.add(mesh);
    disposables.push(geometry, material);
    return mesh;
  };

  // Room shell: vertical gradient espresso (floor) → walnut (walls) → dark ceiling.
  const shell = new THREE.SphereGeometry(20, 32, 16);
  const colors: number[] = [];
  const pos = shell.getAttribute("position");
  const floor = new THREE.Color("#120c08");
  const wall = new THREE.Color("#4a3322");
  const ceiling = new THREE.Color("#1a120d");
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 20; // -1..1
    if (y < 0) tmp.copy(floor).lerp(wall, Math.pow(1 + y, 2.2));
    else tmp.copy(wall).lerp(ceiling, Math.pow(y, 0.8));
    colors.push(tmp.r * intensity, tmp.g * intensity, tmp.b * intensity);
  }
  shell.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const shellMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  scene.add(new THREE.Mesh(shell, shellMat));
  disposables.push(shell, shellMat);

  const look = (m: THREE.Mesh) => m.lookAt(0, 0, 0);

  // Key softbox, up-left and in front (window glow): warm cream.
  add(new THREE.PlaneGeometry(9, 6), "#ffd9a0", 3.2, (m) => {
    m.position.set(-8, 9, 9);
    look(m);
  });
  // Saffron wall band behind the viewer.
  add(new THREE.PlaneGeometry(30, 7), "#e0a526", 0.75, (m) => {
    m.position.set(0, 1, 16);
    look(m);
  });
  // Ochre wall to the left (fills the left-facing bevels with warm tone).
  add(new THREE.PlaneGeometry(14, 10), "#b5741c", 0.55, (m) => {
    m.position.set(-16, 0, 2);
    look(m);
  });
  // Thin rim strip on the right.
  add(new THREE.PlaneGeometry(1.2, 14), "#fff1d6", 2.4, (m) => {
    m.position.set(13, 2, 5);
    look(m);
  });
  // Overhead strip (the long tube light over the arch), gives the arch crown a highlight.
  add(new THREE.PlaneGeometry(10, 0.8), "#fff4e0", 2.6, (m) => {
    m.position.set(1, 15, 4);
    look(m);
  });
  // Tulip-glass sconce bulbs: small and hot.
  const bulb = new THREE.SphereGeometry(0.7, 16, 8);
  add(bulb, "#ffcf87", 14, (m) => m.position.set(-6, 5, 7));
  add(bulb.clone(), "#ffcf87", 10, (m) => m.position.set(7, 4.5, 6));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.035, 0.1, 50, { size });
  pmrem.dispose();
  disposables.forEach((d) => d.dispose());

  const texture = target.texture;
  // Disposing the texture should free the render target as well.
  const originalDispose = texture.dispose.bind(texture);
  texture.dispose = () => {
    originalDispose();
    target.dispose();
  };
  return texture;
}
