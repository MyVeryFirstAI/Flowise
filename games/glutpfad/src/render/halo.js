// The glow in the air around Milo's lantern: one additive sprite that follows the lantern light and breathes with its strength,
// so the light has a visible heart on every tier (also without bloom). createLanternHalo() → update() per frame.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp01 } from '../core/util.js';

const SIZE = 1.5, STRENGTH = 0.3, REFERENCE = 20;     // metres across, additive strength at the usual light intensity

const FRAG = /* glsl */`
uniform vec3 uColor;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  if (r > 1.0) discard;
  float soft = 1.0 - r;
  gl_FragColor = vec4(uColor * (soft * soft * 0.2 + pow(soft, 6.0) * 1.3), 1.0);
}`;
const VERT = /* glsl */`
varying vec2 vAt;
uniform float uSize;
void main() {
  vAt = position.xy;
  vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mvPosition.xy += position.xy * uSize;
  mvPosition.z += 0.12;                        // just in front of the glass
  gl_Position = projectionMatrix * mvPosition;
}`;

/** @returns {{mesh: THREE.Mesh, update(): void, dispose(): void}} */
export function createLanternHalo() {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const uniforms = { uColor: { value: new THREE.Color() }, uSize: { value: SIZE / 2 } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'lanternHalo';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return {
    mesh,
    update() {
      const title = G.game?.title, owner = title ? title.milo : G.halfling, light = title ? title.light : owner?.light;
      mesh.visible = !!(light?.parent && light.visible && owner.group?.visible && light.intensity > 0.1);
      if (!mesh.visible) return;
      if (mesh.parent !== G.scene) G.scene.add(mesh);
      light.getWorldPosition(mesh.position);
      const k = Math.min(1.5, light.intensity / REFERENCE);
      uniforms.uColor.value.copy(light.color).multiplyScalar(STRENGTH * k);
      uniforms.uSize.value = (SIZE / 2) * (0.8 + 0.2 * clamp01(k));
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
