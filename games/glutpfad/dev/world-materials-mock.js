// Harness mock of src/render/materials.js: no ground textures and no colours, so terrain.js must fall back to its
// own grain texture and biome palette.
import * as THREE from '../src/three.js';
const cache = new Map();
export function getMaterial(name) {
  if (!cache.has(name)) cache.set(name, new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.85 }));
  return cache.get(name);
}
export function groundTextures() {
  return { base: null, path: null, cliff: null, detailNormal: null };
}
