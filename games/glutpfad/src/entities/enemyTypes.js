// Enemy type registry: stats, archetype and attack lists of every regular enemy. Pure data plus the scaling rules.
//
// Stats are the values of a level-1 enemy on normal difficulty; scaleStats() applies level, elite and difficulty.
// Attack fields (all kinds): id, kind, range (start when the gap to the target is at most this, metres edge to
// edge), minRange?, windup (s of telegraph before the hit), recover (s afterwards = punish window), damage (× atk),
// dmgKind?, stagger?, knockback?, status? ({id, dur?, power? | mul? (× atk), chance?}), cooldown?, weight?, heavy?.
// Kind-specific fields:
//   melee    reach, arc, step, hits?:[{windup?, damage?, clip?, feint?, …}] (strings), gap (s between string hits)
//   lunge / charge / dive   dash (m), speed (m/s), width, stumble? (s of self-stagger when running into a wall),
//            runClip? (looping clip while dashing)
//   shot     projectile, speed, gravity?, count?, gap?, clip? (default: bow draw and release), lock (fraction of windup)
//   volley   projectile, speed, count, gap, homing?
//   slam     r, offset (m in front), shape? 'circle'|'cone', arc?
//   burst    r (self-destruct)
//   support  effect 'heal'|'shield'|'haste', r, power (fraction of the ally's max hp, or haste strength)
//   summon   type, count, max
//   blink    trigger (gap below which it is used), dist
//   backstab fade (s of shimmer before the teleport), reach

/** Per-level growth (compounding) of hit points and attack. */
export const LEVEL_SCALE = { hp: 1.12, atk: 1.11, def: 1.04 };
/** Elite modifiers. */
export const ELITE = { hp: 1.8, dmg: 1.3, scale: 1.18, poise: 1.5, xp: 2.2, glow: 2.2 };
/** Difficulty: hit points, damage and the pause between two attacks of one enemy. */
export const DIFFICULTY = {
  story: { hp: 0.7, dmg: 0.6, rest: 1.35 },
  normal: { hp: 1, dmg: 1, rest: 1 },
  hard: { hp: 1.3, dmg: 1.4, rest: 0.75 },
};

/** @returns {{hp:number,dmg:number,rest:number}} multipliers of a difficulty id (unknown ids count as normal) */
export function difficultyOf(id) { return DIFFICULTY[id] ?? DIFFICULTY.normal; }

/**
 * Final stats of an enemy.
 * @param {object} def entry of ENEMY_TYPES (or a boss definition)
 * @param {number} [level=1] @param {boolean} [elite=false] @param {string} [difficulty='normal']
 * @returns {{hp:number, atk:number, def:number, poise:number, xp:number}}
 */
export function scaleStats(def, level = 1, elite = false, difficulty = 'normal') {
  const l = Math.max(0, level - 1), diff = difficultyOf(difficulty);
  return {
    hp: Math.round(def.hp * Math.pow(LEVEL_SCALE.hp, l) * (elite ? ELITE.hp : 1) * diff.hp),
    atk: def.atk * Math.pow(LEVEL_SCALE.atk, l) * (elite ? ELITE.dmg : 1) * diff.dmg,
    def: def.def * Math.pow(LEVEL_SCALE.def, l),
    poise: def.poise * (elite ? ELITE.poise : 1),
    xp: Math.round(def.xp * (elite ? ELITE.xp : 1)),
  };
}

const BLEED = { id: 'bleed', dur: 5, mul: 0.14 };
const BURN = { id: 'burn', dur: 3, mul: 0.2, chance: 0.6 };
const SLOW = { id: 'slow', dur: 2.5, power: 0.35 };

/** @type {Object<string, object>} */
export const ENEMY_TYPES = {
  wicht: {
    id: 'wicht', name: 'Fahlwicht', model: 'wicht', ai: 'swarm', scale: 1, fahl: true,
    hp: 36, atk: 6, def: 0, speed: 4.4, radius: 0.36, height: 1.15, poise: 8, xp: 8, gold: 2, aggro: 13,
    voice: 'wicht_screech', deathFx: 'shadow',
    attacks: [
      { id: 'kratzer', kind: 'melee', range: 1.2, reach: 1.7, arc: 1.6, windup: 0.38, recover: 0.55, damage: 1, stagger: 6, knockback: 1, cooldown: 1.5 },
    ],
  },
  wicht_speer: {
    id: 'wicht_speer', name: 'Speerwicht', model: 'wicht_speer', ai: 'archer', scale: 1, fahl: true,
    hp: 30, atk: 7, def: 0, speed: 4.0, radius: 0.36, height: 1.15, poise: 8, xp: 10, gold: 2, aggro: 16, pref: [7, 12],
    voice: 'wicht_screech', deathFx: 'shadow',
    attacks: [
      { id: 'speerwurf', kind: 'shot', range: 14, minRange: 3.5, windup: 0.75, recover: 0.7, damage: 1.25, projectile: 'arrow', scale: 1.5,
        speed: 21, gravity: 4, clip: 'throw', stagger: 8, knockback: 1.5, cooldown: 2.8, sfx: 'throw' },
      { id: 'stich', kind: 'melee', range: 1.3, reach: 1.9, arc: 1.2, windup: 0.4, recover: 0.6, damage: 0.8, stagger: 6, clip: 'stab', cooldown: 2.2 },
    ],
  },
  wicht_schamane: {
    id: 'wicht_schamane', name: 'Wichtschamane', model: 'wicht_schamane', ai: 'caster', scale: 1, fahl: true,
    hp: 48, atk: 8, def: 0, speed: 3.4, radius: 0.38, height: 1.25, poise: 10, xp: 16, gold: 4, aggro: 16, pref: [8, 12],
    voice: 'wicht_screech', deathFx: 'shadow',
    attacks: [
      { id: 'fluchkugel', kind: 'volley', range: 15, minRange: 3, windup: 0.8, recover: 0.8, damage: 1.3, projectile: 'shadow', speed: 10,
        count: 1, homing: 1.1, status: { id: 'weaken', dur: 4, power: 0.25, chance: 0.35 }, cooldown: 3.2 },
      { id: 'knochensegen', kind: 'support', range: 30, effect: 'heal', r: 9, power: 0.3, windup: 1.0, recover: 0.7, cooldown: 9 },
      { id: 'wichtruf', kind: 'summon', range: 30, type: 'wicht', count: 2, max: 2, windup: 1.2, recover: 0.8, clip: 'summon', cooldown: 16 },
      { id: 'huschen', kind: 'blink', range: 4, trigger: 3.5, dist: 9, windup: 0.35, recover: 0.3, cooldown: 7 },
    ],
  },
  fahlwolf: {
    id: 'fahlwolf', name: 'Fahlwolf', model: 'fahlwolf', ai: 'lunger', scale: 1, fahl: true,
    hp: 56, atk: 9, def: 1, speed: 6.2, radius: 0.5, height: 1.0, poise: 12, xp: 12, gold: 2, aggro: 18, pref: 6,
    voice: 'wolf_growl', deathFx: 'shadow',
    attacks: [
      { id: 'sprung', kind: 'lunge', range: 7.5, minRange: 2.8, windup: 0.55, recover: 0.75, damage: 1.3, dash: 7.5, speed: 15, width: 1.3,
        stagger: 14, knockback: 4, cooldown: 3.2 },
      { id: 'biss', kind: 'melee', range: 1.3, reach: 1.8, arc: 1.5, windup: 0.3, recover: 0.5, damage: 0.9, stagger: 6, cooldown: 1.8 },
    ],
  },
  moorkriecher: {
    id: 'moorkriecher', name: 'Moorkriecher', model: 'moorkriecher', ai: 'lunger', scale: 1, fahl: true,
    hp: 64, atk: 9, def: 2, speed: 5.0, radius: 0.5, height: 0.9, poise: 14, xp: 13, gold: 3, aggro: 14, pref: 5,
    resist: { nature: 0.6, fire: 1.25 }, voice: 'wolf_growl', deathFx: 'splash',
    attacks: [
      { id: 'schlammsprung', kind: 'lunge', range: 6, minRange: 2.4, windup: 0.65, recover: 0.85, damage: 1.2, dash: 5.5, speed: 12, width: 1.4,
        stagger: 12, knockback: 3, status: BLEED, cooldown: 3.4 },
      { id: 'kralle', kind: 'melee', range: 1.4, reach: 1.9, arc: 1.7, windup: 0.35, recover: 0.55, damage: 0.9, stagger: 6,
        status: { ...BLEED, chance: 0.5 }, cooldown: 1.9 },
    ],
  },
  schrat: {
    id: 'schrat', name: 'Moorschrat', model: 'schrat', ai: 'brute', scale: 1, fahl: true,
    hp: 260, atk: 14, def: 6, speed: 2.8, radius: 0.8, height: 2.4, poise: 60, xp: 30, gold: 8, aggro: 15, knockResist: 0.6, rest: 1.2,
    resist: { nature: 0.7 }, voice: 'brute_roar', hitSfx: 'hit_flesh', deathFx: 'splash',
    attacks: [
      { id: 'asthieb', kind: 'slam', range: 2.2, r: 2.6, offset: 1.6, windup: 1.0, recover: 1.5, damage: 2.2, stagger: 40, knockback: 6,
        clip: 'slam', cooldown: 3.2, heavy: true },
      { id: 'ansturm', kind: 'charge', range: 13, minRange: 6, windup: 0.9, recover: 1.6, damage: 1.8, dash: 12, speed: 11, width: 2.2,
        stagger: 40, knockback: 8, stumble: 1.2, runClip: 'charge', cooldown: 9, heavy: true },
    ],
  },
  irrlicht: {
    id: 'irrlicht', name: 'Irrlicht', model: 'irrlicht', ai: 'exploder', scale: 1, fahl: true,
    hp: 18, atk: 12, def: 0, speed: 3.6, radius: 0.35, height: 0.8, poise: 6, xp: 9, gold: 1, aggro: 16, hover: 0.7,
    resist: { light: 1.5, shadow: 0.5 }, statusImmune: { bleed: true, root: true }, voice: 'ghost_wail', deathFx: 'light',
    attacks: [
      { id: 'zerplatzen', kind: 'burst', range: 1.6, r: 3.2, windup: 1.1, recover: 0.1, damage: 2.3, dmgKind: 'shadow', stagger: 25, knockback: 5 },
    ],
  },
  raeuber: {
    id: 'raeuber', name: 'Wegelagerer', model: 'raeuber', ai: 'soldier', scale: 1, fahl: false,
    hp: 100, atk: 10, def: 5, speed: 4.2, radius: 0.42, height: 1.8, poise: 20, xp: 16, gold: 6, aggro: 15,
    guard: { power: 0.55, arc: 2.2, stamina: 34 }, hitSfx: 'hit_flesh', deathFx: 'dust',
    attacks: [
      { id: 'doppelhieb', kind: 'melee', range: 1.5, reach: 2.1, arc: 1.8, windup: 0.45, gap: 0.42, recover: 0.8, damage: 1, stagger: 10,
        hits: [{}, { damage: 1.15 }], cooldown: 2.2 },
      { id: 'stoss', kind: 'melee', range: 1.7, reach: 2.3, arc: 1.2, windup: 0.6, recover: 0.9, damage: 1.4, stagger: 18, knockback: 4,
        clip: 'attack3', cooldown: 5 },
    ],
  },
  raeuber_schuetze: {
    id: 'raeuber_schuetze', name: 'Armbrustschütze', model: 'raeuber_schuetze', ai: 'archer', scale: 1, fahl: false,
    hp: 58, atk: 11, def: 2, speed: 4.0, radius: 0.42, height: 1.8, poise: 14, xp: 16, gold: 6, aggro: 20, pref: [10, 16],
    hitSfx: 'hit_flesh', deathFx: 'dust',
    attacks: [
      { id: 'bolzen', kind: 'shot', range: 19, minRange: 4.5, windup: 0.95, recover: 0.9, damage: 1.5, projectile: 'bolt', speed: 28, gravity: 1.5,
        stagger: 10, knockback: 2, clip: 'shoot', cooldown: 3.2 },
      { id: 'tritt', kind: 'melee', range: 1.3, reach: 1.8, arc: 1.4, windup: 0.35, recover: 0.6, damage: 0.6, stagger: 14, knockback: 5, clip: 'bash',
        cooldown: 4 },
    ],
  },
  raeuber_schlaeger: {
    id: 'raeuber_schlaeger', name: 'Schläger', model: 'raeuber_schlaeger', ai: 'brute', scale: 1, fahl: false,
    hp: 230, atk: 14, def: 5, speed: 3.2, radius: 0.6, height: 2.05, poise: 50, xp: 28, gold: 9, aggro: 15, knockResist: 0.5, rest: 1.1,
    voice: 'brute_roar', deathFx: 'dust',
    attacks: [
      { id: 'keulenschlag', kind: 'slam', range: 2.1, r: 2.4, offset: 1.5, windup: 0.85, recover: 1.3, damage: 2, stagger: 35, knockback: 5,
        clip: 'slam', cooldown: 3, heavy: true },
      { id: 'rempler', kind: 'charge', range: 11, minRange: 5, windup: 0.8, recover: 1.4, damage: 1.6, dash: 10, speed: 12, width: 1.9,
        stagger: 35, knockback: 7, stumble: 1.1, runClip: 'charge', cooldown: 8, heavy: true },
    ],
  },
  russling: {
    id: 'russling', name: 'Rußling', model: 'russling', ai: 'swarm', scale: 1, fahl: true,
    hp: 32, atk: 6, def: 0, speed: 4.8, radius: 0.34, height: 1.0, poise: 8, xp: 9, gold: 2, aggro: 13,
    resist: { fire: 0.4, frost: 1.4 }, statusImmune: { burn: true }, voice: 'wicht_screech', deathFx: 'ember',
    attacks: [
      { id: 'glutkratzer', kind: 'melee', range: 1.2, reach: 1.7, arc: 1.6, windup: 0.32, recover: 0.5, damage: 0.9, stagger: 6, status: BURN,
        cooldown: 1.4 },
    ],
  },
  steinling: {
    id: 'steinling', name: 'Steinling', model: 'steinling', ai: 'brute', scale: 1, fahl: true,
    hp: 200, atk: 13, def: 16, speed: 2.6, radius: 0.7, height: 1.5, poise: 70, xp: 26, gold: 7, aggro: 12, knockResist: 0.7, rest: 1.1,
    resist: { phys: 0.8, fire: 0.8, frost: 0.8 }, statusImmune: { bleed: true, burn: true }, hitSfx: 'hit_stone', voice: 'golem_stomp',
    deathFx: 'rock_debris',
    attacks: [
      { id: 'stampfer', kind: 'slam', range: 1.8, r: 3.0, offset: 0, windup: 0.9, recover: 1.4, damage: 1.9, stagger: 35, knockback: 5,
        clip: 'stomp', cooldown: 3.2, heavy: true },
      { id: 'rollen', kind: 'charge', range: 10, minRange: 5, windup: 0.85, recover: 1.5, damage: 1.5, dash: 9, speed: 10, width: 1.8,
        stagger: 30, knockback: 6, stumble: 1.3, runClip: 'run', cooldown: 8, heavy: true },
    ],
  },
  harpyie: {
    id: 'harpyie', name: 'Sturmharpyie', model: 'harpyie', ai: 'flyer', scale: 1, fahl: true,
    hp: 58, atk: 10, def: 1, speed: 6, radius: 0.5, height: 1.5, poise: 12, xp: 16, gold: 4, aggro: 20, hover: 3.2, pref: 7,
    resist: { frost: 0.8 }, voice: 'harpy_cry', deathFx: 'feathers',
    attacks: [
      { id: 'sturzflug', kind: 'dive', range: 11, minRange: 3.5, windup: 0.7, recover: 0.5, low: 1.4, damage: 1.4, dash: 12, speed: 16, width: 1.6,
        stagger: 14, knockback: 3, cooldown: 4 },
      { id: 'krallenstoss', kind: 'dive', range: 3.5, windup: 0.6, recover: 0.5, low: 1.6, damage: 1.1, dash: 6, speed: 13, width: 1.6, stagger: 10,
        knockback: 2, cooldown: 3.2 },
      { id: 'federpfeil', kind: 'shot', range: 14, minRange: 5, windup: 0.65, recover: 0.5, damage: 0.8, projectile: 'thorn', speed: 22, gravity: 1,
        clip: 'throw', stagger: 4, cooldown: 5.5, sfx: 'throw' },
    ],
  },
  frostgaenger: {
    id: 'frostgaenger', name: 'Frostgänger', model: 'frostgaenger', ai: 'soldier', scale: 1, fahl: true,
    hp: 105, atk: 10, def: 6, speed: 3.6, radius: 0.44, height: 1.85, poise: 24, xp: 18, gold: 5, aggro: 15,
    guard: { power: 0.5, arc: 2.0, stamina: 30 }, resist: { frost: 0.4, fire: 1.35 }, statusImmune: { slow: true, frozen: true },
    voice: 'ghost_wail', deathFx: 'frost',
    attacks: [
      { id: 'frosthieb', kind: 'melee', range: 1.5, reach: 2.1, arc: 1.8, windup: 0.5, gap: 0.45, recover: 0.85, damage: 1.05, stagger: 10,
        hits: [{}, { damage: 1.2 }], status: SLOW, cooldown: 2.4 },
      { id: 'frosthauch', kind: 'slam', range: 3, r: 4.2, offset: 0, shape: 'cone', arc: 1.3, windup: 0.85, recover: 1.0, damage: 1.2, dmgKind: 'frost',
        stagger: 12, knockback: 2, status: { id: 'slow', dur: 3.5, power: 0.45 }, clip: 'breath', fx: 'frost', sfx: 'spell_frost', cooldown: 6.5 },
    ],
  },
  eisbrut: {
    id: 'eisbrut', name: 'Eisbrut', model: 'eisbrut', ai: 'swarm', scale: 1, fahl: true,
    hp: 36, atk: 6, def: 1, speed: 4.4, radius: 0.36, height: 0.9, poise: 8, xp: 9, gold: 2, aggro: 13,
    resist: { frost: 0.4, fire: 1.4 }, statusImmune: { slow: true, frozen: true }, voice: 'wicht_screech', deathFx: 'frost',
    attacks: [
      { id: 'eisbiss', kind: 'melee', range: 1.2, reach: 1.7, arc: 1.6, windup: 0.34, recover: 0.5, damage: 0.9, dmgKind: 'frost', stagger: 6,
        status: { id: 'slow', dur: 1.8, power: 0.25, chance: 0.4 }, cooldown: 1.5 },
    ],
  },
  aschenritter: {
    id: 'aschenritter', name: 'Aschenritter', model: 'aschenritter', ai: 'knight', scale: 1, fahl: true,
    hp: 170, atk: 12, def: 12, speed: 3.6, radius: 0.46, height: 1.95, poise: 45, xp: 28, gold: 8, aggro: 15, knockResist: 0.3,
    guard: { power: 0.8, arc: 2.4, stamina: 60 }, resist: { fire: 0.7 }, hitSfx: 'hit_metal', voice: 'ghost_wail', deathFx: 'ash_puff',
    attacks: [
      { id: 'klingenfolge', kind: 'melee', range: 1.6, reach: 2.3, arc: 1.9, windup: 0.5, gap: 0.45, recover: 1.0, damage: 1, stagger: 12,
        hits: [{}, {}, { damage: 1.4, heavy: true, stagger: 22, knockback: 3 }], cooldown: 2.6 },
      { id: 'schildstoss', kind: 'melee', range: 1.5, reach: 2.0, arc: 1.5, windup: 0.4, recover: 0.8, damage: 0.7, stagger: 45, knockback: 5,
        status: { id: 'stun', dur: 0.8 }, clip: 'bash', vsBlock: 4, cooldown: 6 },
    ],
  },
  aschenschuetze: {
    id: 'aschenschuetze', name: 'Aschenschütze', model: 'aschenschuetze', ai: 'archer', scale: 1, fahl: true,
    hp: 66, atk: 12, def: 3, speed: 3.8, radius: 0.42, height: 1.85, poise: 14, xp: 18, gold: 5, aggro: 22, pref: [11, 17],
    resist: { fire: 0.7 }, voice: 'ghost_wail', deathFx: 'ash_puff',
    attacks: [
      { id: 'aschepfeil', kind: 'shot', range: 20, minRange: 4.5, windup: 0.8, recover: 0.8, damage: 1.5, projectile: 'arrow', speed: 30, gravity: 2,
        stagger: 8, status: { ...BURN, chance: 0.4 }, clip: 'shoot', cooldown: 2.8 },
      { id: 'doppelschuss', kind: 'shot', range: 18, minRange: 6, windup: 1.0, recover: 1.0, damage: 1.1, projectile: 'arrow', speed: 30, gravity: 2,
        count: 2, gap: 0.28, stagger: 8, clip: 'shoot', cooldown: 7.5 },
      { id: 'kolbenstoss', kind: 'melee', range: 1.3, reach: 1.8, arc: 1.4, windup: 0.35, recover: 0.6, damage: 0.6, stagger: 14, knockback: 5, clip: 'attack2',
        cooldown: 4 },
    ],
  },
  aschenmagier: {
    id: 'aschenmagier', name: 'Aschenmagier', model: 'aschenmagier', ai: 'caster', scale: 1, fahl: true,
    hp: 76, atk: 12, def: 2, speed: 3.4, radius: 0.42, height: 1.9, poise: 14, xp: 24, gold: 7, aggro: 20, pref: [9, 14],
    resist: { fire: 0.5, frost: 1.25 }, voice: 'ghost_wail', deathFx: 'ash_puff',
    attacks: [
      { id: 'aschebolzen', kind: 'volley', range: 17, minRange: 3, windup: 0.8, recover: 0.8, damage: 1.15, projectile: 'fireball', speed: 15,
        count: 2, gap: 0.35, status: { ...BURN, chance: 0.35 }, cooldown: 3.4 },
      { id: 'aschenschild', kind: 'support', range: 30, effect: 'shield', r: 10, power: 0.3, windup: 0.9, recover: 0.6, cooldown: 12 },
      { id: 'erwecken', kind: 'summon', range: 30, type: 'russling', count: 2, max: 2, windup: 1.3, recover: 0.8, clip: 'summon', cooldown: 18 },
      { id: 'aschenschritt', kind: 'blink', range: 4, trigger: 3.5, dist: 10, windup: 0.35, recover: 0.3, cooldown: 7 },
    ],
  },
  schattenalb: {
    id: 'schattenalb', name: 'Schattenalb', model: 'schattenalb', ai: 'stalker', scale: 1, fahl: true,
    hp: 84, atk: 13, def: 2, speed: 5.4, radius: 0.4, height: 1.85, poise: 16, xp: 24, gold: 7, aggro: 20, pref: 8, miloBias: 2,
    resist: { shadow: 0.5, light: 1.4 }, voice: 'ghost_wail', deathFx: 'shadow',
    attacks: [
      { id: 'meucheln', kind: 'backstab', range: 16, minRange: 3, fade: 0.6, windup: 0.5, recover: 1.1, damage: 1.9, reach: 2.1, stagger: 20,
        knockback: 2, status: BLEED, clip: 'backstab', cooldown: 5.5 },
      { id: 'schattenklinge', kind: 'melee', range: 1.5, reach: 2.0, arc: 1.7, windup: 0.32, recover: 0.6, damage: 1, stagger: 8, cooldown: 2 },
    ],
  },
  daemmergarde: {
    id: 'daemmergarde', name: 'Dämmergarde', model: 'daemmergarde', ai: 'knight', scale: 1.06, fahl: true,
    hp: 230, atk: 14, def: 14, speed: 3.8, radius: 0.5, height: 2.1, poise: 60, xp: 36, gold: 10, aggro: 16, knockResist: 0.4,
    guard: { power: 0.85, arc: 2.5, stamina: 85 }, resist: { shadow: 0.6, light: 1.25 }, hitSfx: 'hit_metal', voice: 'ghost_wail',
    deathFx: 'shadow',
    attacks: [
      { id: 'daemmerfolge', kind: 'melee', range: 1.7, reach: 2.4, arc: 2.0, windup: 0.5, gap: 0.42, recover: 1.0, damage: 1.1, stagger: 14,
        hits: [{}, {}, { damage: 1.6, heavy: true, stagger: 26, knockback: 4 }], cooldown: 2.6 },
      { id: 'schildramme', kind: 'melee', range: 1.6, reach: 2.1, arc: 1.5, windup: 0.4, recover: 0.85, damage: 0.8, stagger: 50, knockback: 6,
        status: { id: 'stun', dur: 1.0 }, clip: 'attack2', vsBlock: 4, cooldown: 6 },
      { id: 'daemmerstoss', kind: 'lunge', range: 7, minRange: 3.5, windup: 0.7, recover: 1.0, damage: 1.7, dmgKind: 'shadow', dash: 6.5, speed: 13,
        width: 1.5, stagger: 26, knockback: 5, clip: 'thrust', cooldown: 7 },
    ],
  },
};
