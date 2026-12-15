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
  options: { intensity?: number; size?: number; warmth?: number } = {},
): THREE.Texture {
  const { intensity = 1, size = 256, warmth = 1 } = options;
  /** warmth 0 → neutral greys (for silver / chrome), 1 → the full lamp-lit salon. */
  const tint = (c: THREE.Color) => {
    const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    return c.lerp(new THREE.Color(l, l, l), 1 - warmth);
  };
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  const add = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, scale: number, setup: (m: THREE.Mesh) => void) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    tint(material.color).multiplyScalar(scale * intensity);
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
  const floor = new THREE.Color("#0a0604");
  const wall = new THREE.Color("#2b1d13");
  const ceiling = new THREE.Color("#0e0907");
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 20; // -1..1
    if (y < 0) tmp.copy(floor).lerp(wall, Math.pow(1 + y, 2.2));
    else tmp.copy(wall).lerp(ceiling, Math.pow(y, 0.8));
    tint(tmp);
    colors.push(tmp.r * intensity, tmp.g * intensity, tmp.b * intensity);
  }
  shell.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const shellMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  scene.add(new THREE.Mesh(shell, shellMat));
  disposables.push(shell, shellMat);

  const look = (m: THREE.Mesh) => m.lookAt(0, 0, 0);

  // Key softbox, up-left and in front (window glow): warm cream.
  add(new THREE.PlaneGeometry(8, 5), "#ffe2b0", 5.0, (m) => {
    m.position.set(-8, 9, 9);
    look(m);
  });
  // Saffron wall band behind the viewer.
  add(new THREE.PlaneGeometry(30, 5), "#e0a526", 0.45, (m) => {
    m.position.set(0, 1, 16);
    look(m);
  });
  // Ochre wall to the left (fills the left-facing bevels with warm tone).
  add(new THREE.PlaneGeometry(14, 10), "#b5741c", 0.25, (m) => {
    m.position.set(-16, 0, 2);
    look(m);
  });
  // Thin rim strip on the right.
  add(new THREE.PlaneGeometry(1.0, 14), "#fff4e2", 3.2, (m) => {
    m.position.set(13, 2, 5);
    look(m);
  });
  // Overhead strip (the long tube light over the arch), gives the arch crown a highlight.
  add(new THREE.PlaneGeometry(10, 0.7), "#fff6e6", 4.0, (m) => {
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
