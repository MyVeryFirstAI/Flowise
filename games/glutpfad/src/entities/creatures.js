// Visuals of every enemy, boss and NPC model. registerCreatures() makes buildCharacter(id) resolve all ids in MODELS
// (schema.js); the game calls it once at boot. Importing this module registers nothing.
import { registerParts } from './creatures/parts.js';
import { registerWichte } from './creatures/wichte.js';
import { registerEnemies } from './creatures/enemies.js';
import { registerBeasts } from './creatures/beasts.js';
import { registerBosses } from './creatures/bosses.js';
import { registerVhar } from './creatures/vhar.js';
import { registerNpcs } from './creatures/npcs.js';
import { disposeCreatureCache } from './creatures/kit.js';
import { CREATURE_DIMENSIONS } from './creatures/dims.js';

let registered = false;

/** Register all creature, boss and NPC builders with characters.js (idempotent). */
export function registerCreatures() {
  if (registered) return;
  registered = true;
  registerParts();
  registerWichte();
  registerEnemies();
  registerBeasts();
  registerBosses();
  registerVhar();
  registerNpcs();
}

export { CREATURE_DIMENSIONS, disposeCreatureCache };
