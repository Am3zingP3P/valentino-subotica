import * as THREE from "three";

/**
 * Physically based gilt (gold leaf over gesso): fully metallic, mid-low roughness. The vertex colour
 * carries baked occlusion / burnish from the moulding profile, so recesses read darker and the
 * crowns catch the lamp. It needs the warm PMREM environment to look like gold, not yellow paint.
 */
export function createGiltMaterial(options: { color?: THREE.ColorRepresentation; roughness?: number; envMapIntensity?: number } = {}) {
  const { color = "#f6d48f", roughness = 0.27, envMapIntensity = 1.45 } = options;
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 1,
    roughness,
    vertexColors: true,
    envMapIntensity,
  });
}

/** Polished brass (sconce arms, boombox trims are chrome instead). */
export function createBrassMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#d6a85a", metalness: 1, roughness: 0.38, envMapIntensity: 1 });
}

export function createChromeMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#e6e7e8", metalness: 1, roughness: 0.18, envMapIntensity: 1.1 });
}
