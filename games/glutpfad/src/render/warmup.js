// Everything a chapter will show later is prepared behind the loading screen: the models of all foes, bosses and people it
// names are built (their geometry stays cached), rare effects get their meshes, and every shader is linked and drawn once.
// Without this the first arrow, the first corpse or the arrival of a boss stops the picture on phones.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { MODELS, WEATHER } from '../story/schema.js';
import { ENEMY_TYPES } from '../entities/enemyTypes.js';
import { BOSSES, createHazardPreview } from '../entities/bosses.js';
import { buildCharacter } from '../entities/characters.js';
import { propMaterial } from '../world/props/mats.js';

const HEROES = new Set(['elf', 'dwarf', 'human', 'halfling']);

/**
 * Ids from `names` that a chapter mentions anywhere (beats, triggers, npcs, waves), including what its foes and bosses use.
 * @param {object} chapter @param {string[]} [names] model ids by default @returns {string[]}
 */
export function mentioned(chapter, names = MODELS) {
  const known = new Set(names), found = new Set(), foes = new Set();
  const walk = (value) => {
    if (typeof value === 'string') {
      if (known.has(value) && !HEROES.has(value)) found.add(value);
      if (foes.has(value)) return;
      foes.add(value);
      if (Object.hasOwn(ENEMY_TYPES, value)) walk(ENEMY_TYPES[value]);
      if (Object.hasOwn(BOSSES, value)) walk(BOSSES[value]);
    } else if (value && typeof value === 'object') for (const key in value) walk(value[key]);
  };
  walk(chapter);
  return [...found];
}

/** Npcs of a chapter that differ from their model (`look`): their shape is built behind the loading screen, too. */
function variants(chapter) {
  const found = [];
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value.look && typeof value.model === 'string') found.push([value.model, value.look]);
    for (const key in value) walk(value[key]);
  };
  walk(chapter);
  return found;
}

/**
 * Prepare a loaded chapter. Call it once the party and the level stand in the scene.
 * @param {object} chapter
 * @param {{step?:(share:number)=>Promise<boolean|void>}} [o] step is awaited between models (0…1); resolve to false to stop
 * @returns {Promise<{dispose():void}>} keep it as long as the chapter runs: the shaders live as long as these materials do
 */
export async function warmUp(chapter, { step } = {}) {
  const group = new THREE.Group(), kept = new Map(), extras = [];
  group.name = 'warmup';
  const done = {
    dispose() {
      group.removeFromParent();
      for (const model of kept.values()) model.dispose?.();
      kept.clear();
      for (const extra of extras) extra.dispose();
      extras.length = 0;
    },
  };
  const ids = mentioned(chapter), rest = [], at = G.player?.pos;
  if (at) group.position.set(at.x, at.y, at.z);
  G.scene.add(group);
  try {
    for (let i = 0; i < ids.length; i++) {
      const model = buildCharacter(ids[i]), mat = model.rig?.material;
      group.add(model.group);
      const key = mat ? `${mat.customProgramCacheKey()}|${mat.transparent}` : ids[i];
      if (kept.has(key)) rest.push(model); else kept.set(key, model);
      if (await step?.((i + 1) / (ids.length + 2)) === false) return done;
    }
    for (const [model, look] of variants(chapter)) rest.push(buildCharacter(model, look));
    G.projectiles?.prepare?.();
    G.weather?.prepare?.(mentioned(chapter, WEATHER));
    G.player?.runtime?.prepare?.();
    if (ids.some((id) => BOSSES[id])) extras.push(createHazardPreview());
    const box = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    for (const key of ['item', 'glow']) group.add(new THREE.Mesh(box, propMaterial(key)));
    extras.push(box);
    if (G.fx?.root && G.fx.root.parent !== G.scene) G.scene.add(G.fx.root);
    await G.renderer.warmUp();
  } finally {
    for (const model of rest) model.dispose?.();
    group.visible = false;
  }
  return done;
}
