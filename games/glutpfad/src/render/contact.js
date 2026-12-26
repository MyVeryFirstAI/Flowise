// Contact shadows: a soft dark patch under every character near the camera, so nobody floats – also in shade, in caves and
// for those too far away to cast a real shadow. One instanced draw call. createContactShadows() → update(camera) per frame.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp01 } from '../core/util.js';

const MAX = 28, RANGE = 38, LIFT = 0.035;

const VERT = /* glsl */`
attribute float aDark;
varying vec2 vAt;
varying float vDark;
void main() {
  vAt = position.xy; vDark = aDark;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}`;
const FRAG = /* glsl */`
varying vec2 vAt;
varying float vDark;
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  float core = 1.0 - r;
  gl_FragColor = vec4(0.0, 0.0, 0.0, core * core * vDark);
}`;

/** @returns {{mesh: THREE.InstancedMesh, update(camera: THREE.Camera): void, dispose(): void}} */
export function createContactShadows() {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const dark = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  dark.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aDark', dark);
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true,
    depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geometry, material, MAX);
  mesh.name = 'contactShadows';
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;                 // below ground marks and particles
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const at = new THREE.Vector3(), normal = new THREE.Vector3(), scale = new THREE.Vector3(), quat = new THREE.Quaternion(), m = new THREE.Matrix4();
  const FACE = new THREE.Vector3(0, 0, 1);
  let count = 0;

  function put(group, radius, camera, share) {
    const level = G.level;
    if (count >= MAX || !group?.visible || !level) return;
    const p = group.position, dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(dx, dz);
    if (d > RANGE) return;
    const ground = level.coverAt ? level.coverAt(p.x, p.z) : level.heightAt(p.x, p.z);
    const y = Math.max(ground, Math.min(p.y, ground + 1.2));      // decks and bridges carry their own height
    const above = p.y - y, k = share * clamp01(1 - above / 2.6) * clamp01((RANGE - d) / 8);
    if (k < 0.02) return;
    if (level.normalAt) level.normalAt(p.x, p.z, normal); else normal.set(0, 1, 0);
    quat.setFromUnitVectors(FACE, normal);
    m.compose(at.set(p.x, y + LIFT, p.z), quat, scale.setScalar(radius * (1 + above * 0.25)));
    mesh.setMatrixAt(count, m);
    dark.array[count++] = k;
  }

  return {
    mesh,
    /** Place the patches for the coming frame. */
    update(camera) {
      if (mesh.parent !== G.scene) G.scene.add(mesh);
      count = 0;
      const title = G.game?.title;
      if (title) put(title.milo?.group, 0.55, camera, 0.7);
      for (const a of G.actors ?? []) if (a.group) put(a.group, Math.max(0.42, (a.radius ?? 0.4) * 1.5), camera, a.alive === false ? 0.35 : 0.62);
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      dark.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}
