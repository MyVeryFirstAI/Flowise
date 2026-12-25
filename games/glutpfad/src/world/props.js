// PLACEHOLDER (will be replaced by the props module). Implements the buildProps contract with nothing in it.
import * as THREE from '../three.js';
export function buildProps(level, chapterDef) {
  return { group: new THREE.Group(), colliders: [], objects: {}, update() {}, dispose() {} };
}
