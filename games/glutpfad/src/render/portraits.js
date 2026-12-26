// Portraits of the heroes for the menus: renders a character once with film-like key, fill and rim light into a canvas with a
// transparent background. heroPortrait(id, opts) → HTMLCanvasElement or null (no renderer yet, context lost). The caller keeps
// the canvas; nothing stays on the GPU. Call it while a menu is open, not during a fight (compiles one shader variant).
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { buildCharacter } from '../entities/characters.js';

/** Colour of the light from behind, per class; the key light is always the warm one of the lantern. */
const RIM = { elf: 0x9fe08a, dwarf: 0xffc878, human: 0xff8a5c, halfling: 0xffb060 };

/**
 * @param {string} id character id ('elf', 'dwarf', 'human', 'halfling', …)
 * @param {{width?: number, height?: number, zoom?: number, turn?: number, clip?: string}} [opts] size in pixels, zoom 1 = head
 *   and chest, 0.5 = to the knees; turn = yaw of the character in radians
 * @returns {HTMLCanvasElement|null}
 */
export function heroPortrait(id, { width = 420, height = 420, zoom = 1, turn = 0.5, clip = 'idle' } = {}) {
  const three = G.renderer?.three;
  if (!three || three.getContext().isContextLost()) return null;
  const scene = new THREE.Scene(), hero = buildCharacter(id, { seed: 0.3 }), h = hero.height;
  const target = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const old = { target: three.getRenderTarget(), alpha: three.getClearAlpha(), color: three.getClearColor(new THREE.Color()), shadow: three.shadowMap.autoUpdate };
  try {
    hero.group.rotation.y = turn;
    scene.add(hero.group);
    hero.anim?.play?.(clip);
    for (let i = 0; i < 30; i++) { hero.anim?.update?.(1 / 30); hero.group.updateMatrixWorld(true); hero.rig?.update?.(1 / 30); }
    const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
    const side = turn < 0 ? -1 : 1;                          // the key light stands on the side the face turns to
    light(0xffc890, 3.6, 1.0 * side, 0.9, 1.9);
    light(RIM[id] ?? 0xffffff, 3.6, -1.6 * side, 1.0, -1.4);
    scene.add(new THREE.HemisphereLight(0x7f93b8, 0x4a382c, 1.5));
    const span = (h * 0.36) / zoom + 0.08, top = h * 1.06, y = top - span / 2, camera = new THREE.PerspectiveCamera(24, width / height, 0.1, 20);
    camera.position.set(0, y + 0.05, span / (2 * Math.tan((12 * Math.PI) / 180)));
    camera.lookAt(0, y, 0);
    three.shadowMap.autoUpdate = false;
    three.setRenderTarget(target);
    three.setClearColor(0x000000, 0);
    three.clear();
    three.render(scene, camera);
    const raw = new Uint8Array(width * height * 4);
    three.readRenderTargetPixels(target, 0, 0, width, height, raw);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height), row = width * 4;
    for (let j = 0; j < height; j++) image.data.set(raw.subarray((height - 1 - j) * row, (height - j) * row), j * row);
    ctx.putImageData(image, 0, 0);
    return canvas;
  } catch (err) {
    console.warn(`[portrait] ${id}: ${err?.message ?? err}`);
    return null;
  } finally {
    three.setRenderTarget(old.target);
    three.setClearColor(old.color, old.alpha);
    three.shadowMap.autoUpdate = old.shadow;
    target.dispose();
    hero.dispose?.();
  }
}
