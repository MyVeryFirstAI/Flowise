// Clear view of the hero: whatever stands between the follow camera and him is dithered away in a small cone, and so is
// what hangs right in front of the lens. Used by the materials of props (roofs, lintels, tents, branches) and characters
// (a boss with his back to the camera stays visible as a veil).
import * as THREE from '../three.js';

/** Radius (m, at the hero) of the opening. */
const SIGHT_RADIUS = 1.35;

/** Hero in view space and radius of the opening (0 = off). Shared by all materials with SIGHT_PARS. */
export const uSight = { value: new THREE.Vector4(0, 0, -1, 0) };

const at = new THREE.Vector3();

/** Set the opening for the coming frame; pass no hero to switch it off (cutscenes, title). */
export function aimSight(camera, hero) {
  const sight = uSight.value;
  if (!hero?.pos) { sight.w = 0; return; }
  camera.updateMatrixWorld();
  at.set(hero.pos.x, hero.pos.y + (hero.height ?? 1.8) * 0.55, hero.pos.z).applyMatrix4(camera.matrixWorldInverse);
  sight.set(at.x, at.y, at.z, -at.z > 1 ? SIGHT_RADIUS : 0);
}

export const SIGHT_PARS = 'uniform vec4 uSight;\n';

/**
 * Fragment code, to be put in place of '#include <clipping_planes_fragment>' (needs vViewPosition).
 * @param {string} near distance range in which things in front of the lens come back, e.g. '0.3, 1.5'
 * @param {number} veil share that stays visible in the opening @param {string} [when] extra condition
 */
export const sightBody = (near, veil, when = '') => /* glsl */`
  if (uSight.w > 0.0${when ? ` && ${when}` : ''}) {
    vec3 sPos = -vViewPosition;
    float sLen = length(uSight.xyz), sAt = dot(sPos, uSight.xyz) / (sLen * sLen);
    float sKeep = smoothstep(${near}, length(sPos));
    if (sAt > 0.0 && sAt < 1.0 - 0.65 / sLen) {
      sKeep = min(sKeep, mix(${veil.toFixed(2)}, 1.0, smoothstep(0.5, 1.0, length(sPos - uSight.xyz * sAt) / (uSight.w * sAt))));
    }
    if (sKeep < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= sKeep) discard;
  }
  #include <clipping_planes_fragment>
`;
