// A small photograph of a realistic body for the party frame, taken once behind the curtain (no file of its own).
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { dress } from './realCharacter.js';

/** @param {string} id model id @param {number} [size] edge in pixels @returns {HTMLCanvasElement|null} null when it cannot be taken */
export function realPortrait(id, size = 160) {
  const three = G.renderer?.three;
  if (!three || three.getContext().isContextLost()) return null;
  const hero = buildCharacter(id, { seed: 0.3 }), body = dress(hero);
  if (!body) { hero.dispose?.(); return null; }
  const scene = new THREE.Scene(), target = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const old = { target: three.getRenderTarget(), alpha: three.getClearAlpha(), color: three.getClearColor(new THREE.Color()), shadow: three.shadowMap.autoUpdate };
  const at = G.player?.pos, level = G.level;
  try {
    scene.add(hero.group);
    if (at) hero.group.position.copy(at);
    body.setActive(true);
    hero.anim.play?.('idle');
    G.level = null;                                        // no slope under the feet of a sitter
    for (let i = 0; i < 24; i++) { hero.anim.update(1 / 30); scene.updateMatrixWorld(true); body.update(); }
    scene.updateMatrixWorld(true);
    const e = body.bones.head.matrixWorld.elements, tall = hero.height, aim = new THREE.Vector3(e[12], e[13] + tall * 0.035, e[14]);
    const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.copy(aim).add(new THREE.Vector3(x, y, z)); l.target.position.copy(aim); scene.add(l, l.target); };
    light(0xffd9b0, 3.0, 1.2, 0.9, 1.8); light(0x9fb4d8, 2.2, -1.6, 0.8, -1.0);
    scene.add(new THREE.HemisphereLight(0xa8b0c0, 0x5a4a3c, 1.9));
    const camera = new THREE.PerspectiveCamera(20, 1, 0.05, 10);
    camera.position.copy(aim).add(new THREE.Vector3(0.36, 0.02, 1).normalize().multiplyScalar(tall * 1.05));
    camera.lookAt(aim);
    three.shadowMap.autoUpdate = false;
    three.setRenderTarget(target); three.setClearColor(0x2a2019, 1); three.clear();
    three.render(scene, camera);
    const raw = new Uint8Array(size * size * 4), row = size * 4;
    three.readRenderTargetPixels(target, 0, 0, size, size, raw);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
    for (let j = 0; j < size; j++) image.data.set(raw.subarray((size - 1 - j) * row, (size - j) * row), j * row);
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
