// A small photograph of a realistic body for the party frame, taken once behind the curtain (no file of its own).
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { dress } from './realCharacter.js';

/** Colour of the light from behind, per hero. */
const RIM = { elf: 0xb8dca8, dwarf: 0xffcf98, human: 0xffa480 };

/** Standing at ease everybody looks at the ground before him; for the photograph the face is raised, half by the neck and half by the head. */
function chinUp({ head, neck }, front = false) {
  const now = new THREE.Vector3(), turn = new THREE.Quaternion(), above = new THREE.Quaternion(), aim = new THREE.Vector3();
  for (const [bone, share] of neck ? [[neck, 0.5], [head, 1]] : [[head, 1]]) {
    const e = head.matrixWorld.elements;
    now.set(e[8], e[9], e[10]).normalize();
    if (front) { const yaw = Math.max(-0.34, Math.min(0.34, Math.atan2(now.x, now.z))), flatLength = Math.hypot(now.x, now.z); aim.set(Math.sin(yaw) * flatLength, 0, Math.cos(yaw) * flatLength); } else aim.copy(now);
    const flat = new THREE.Vector3(aim.x, 0, aim.z).normalize().multiplyScalar(0.9986).setY(0.02).normalize();
    turn.setFromUnitVectors(now, flat); turn.slerp(new THREE.Quaternion(), 1 - share);
    bone.parent.getWorldQuaternion(above);
    bone.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above));
    bone.updateWorldMatrix(false, true);
  }
  // a head that leans to one side is set upright, most of the way
  const e = head.matrixWorld.elements, ahead = new THREE.Vector3(e[8], e[9], e[10]).normalize(), up = new THREE.Vector3(e[4], e[5], e[6]).normalize(), want = new THREE.Vector3(0, 1, 0).addScaledVector(ahead, -ahead.y).normalize();
  turn.setFromUnitVectors(up, want).slerp(new THREE.Quaternion(), 0.25);
  head.parent.getWorldQuaternion(above);
  head.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above));
  head.updateWorldMatrix(false, true);
}

/**
 * @param {string} id model id
 * @param {number|{width?:number, height?:number, turn?:number, zoom?:number, clear?:boolean, clip?:string, face?:boolean}} [o] edge in pixels of a face (or {width, face: true}), or a
 *   picture down to the knees: `zoom` 1 = head and chest, `turn` = yaw of the figure, `clear` = nothing behind it
 * @returns {HTMLCanvasElement|null} null when it cannot be taken
 */
export function realPortrait(id, o = 160) {
  const wide = typeof o === 'object' && !o.face, { width = 160, height = width, turn = 0, zoom = 1, clear = false, clip = 'idle' } = typeof o === 'object' ? o : { width: o };
  const three = G.renderer?.three;
  if (!three || three.getContext().isContextLost()) return null;
  const hero = buildCharacter(id, { seed: 0.3 }), body = dress(hero);
  if (!body) { hero.dispose?.(); return null; }
  o.vary?.(hero);                                          // tools: one certain person among those who share this body (variety.js)
  const scene = new THREE.Scene(), target = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const old = { target: three.getRenderTarget(), alpha: three.getClearAlpha(), color: three.getClearColor(new THREE.Color()), shadow: three.shadowMap.autoUpdate };
  const at = G.player?.pos, level = G.level;
  try {
    scene.add(hero.group);
    if (at) hero.group.position.copy(at);
    body.setActive(true);
    hero.group.rotation.y = turn;
    hero.anim.play?.(clip);
    G.level = null;                                        // no slope under the feet of a sitter
    for (let i = 0; i < 24; i++) { hero.anim.update(1 / 30); scene.updateMatrixWorld(true); body.update(); }
    scene.updateMatrixWorld(true);
    if (wide) {                                             // archers stand sideways: the figure turns until neck and head can do the rest
      const f = body.bones.head.matrixWorld.elements, away = Math.atan2(f[8], f[10]);
      hero.group.rotation.y -= Math.sign(away) * Math.max(0, Math.abs(away) - 0.75);
      for (let i = 0; i < 6; i++) { hero.anim.update(1 / 30); scene.updateMatrixWorld(true); body.update(); }
      scene.updateMatrixWorld(true);
    }
    chinUp(body.bones, wide); scene.updateMatrixWorld(true);
    const e = body.bones.head.matrixWorld.elements, tall = hero.height, aim = new THREE.Vector3(e[12], e[13] + tall * 0.035, e[14]);
    const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.copy(aim).add(new THREE.Vector3(x, y, z)); l.target.position.copy(aim); scene.add(l, l.target); };
    const side = turn < 0 ? -1 : 1;                         // the warm light stands where the face turns to
    light(0xffd9b0, wide ? 4.0 : 3.4, 1.2 * side, 0.9, 1.8); light(RIM[id] ?? 0x9fb4d8, wide ? 3.2 : 2.2, -1.6 * side, 0.8, -1.0);
    scene.add(new THREE.HemisphereLight(0xa8b0c0, 0x5a4a3c, wide ? 2.4 : 2.1));
    const camera = new THREE.PerspectiveCamera(wide ? 24 : 20, width / height, 0.05, 20);
    if (wide) {
      const span = (tall * 0.36) / zoom + 0.08, y = hero.group.position.y + tall * 1.06 - span / 2;
      camera.position.set(hero.group.position.x, y + 0.05, hero.group.position.z + span / (2 * Math.tan((12 * Math.PI) / 180)));
      camera.lookAt(hero.group.position.x, y, hero.group.position.z);
    } else {
      // straight into the face, wherever it looks just now; a little from the side of the warm light
      const ahead = new THREE.Vector3(e[8], 0, e[10]).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.34);
      aim.y -= tall * 0.012; aim.addScaledVector(ahead, 0.02);
      camera.position.copy(aim).addScaledVector(ahead, 1.6); camera.position.y += Math.min(0, e[9]) * 0.7;
      camera.fov = 2 * Math.atan((tall * ({ halfling: 0.125, haeuptling: 0.19 }[id] ?? 0.108)) / 1.6) * 180 / Math.PI; camera.updateProjectionMatrix();
      camera.lookAt(aim);
      for (const l of scene.children) if (l.isDirectionalLight) l.position.sub(aim).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ahead.x, ahead.z) - 0.34).add(aim);
    }
    three.shadowMap.autoUpdate = false;
    three.setRenderTarget(target); three.setClearColor(clear ? 0x000000 : 0x3a2c22, clear ? 0 : 1); three.clear();
    for (let i = 0; i < 2; i++) { three.clear(); three.render(scene, camera); }          // the soft ends of the hair join after the first picture
    const raw = new Uint8Array(width * height * 4), row = width * 4;
    three.readRenderTargetPixels(target, 0, 0, width, height, raw);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height);
    for (let j = 0; j < height; j++) image.data.set(raw.subarray((height - 1 - j) * row, (height - j) * row), j * row);
    ctx.putImageData(image, 0, 0);
    return canvas;
  } catch (err) {
    console.warn(`[pilot] portrait of ${id}: ${err?.message ?? err}`);
    return null;
  } finally {
    G.level = level;
    three.setRenderTarget(old.target); three.setClearColor(old.color, old.alpha); three.shadowMap.autoUpdate = old.shadow;
    target.dispose(); hero.dispose?.();
  }
}
