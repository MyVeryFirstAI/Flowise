// The three protectors: base stats, growth, weapon kits (data), passives and skill trees.
// Everything that modifies the hero (skills, passives, equipment) is a flat list of {k, v} mods that
// collectMods() sums and computeStats() turns into final numbers.
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { ITEMS } from './items.js';

const fx = (k, v) => ({ k, v });

/**
 * Class registry.
 * basic.type 'bow': tap = quick shot, hold = charged piercing shot, dagger when an enemy is adjacent.
 * basic.type 'melee': combo steps {clip, dur, hit (s), chain (s, earliest follow-up), mult (× atk), range, arc,
 *   step (m lunge toward the target), stagger, knockback}.
 * skillTree effects and passive effects are lists of {k, v}: v is added once per rank to mod key k.
 * Keys `<ability>.<param>` tune abilities (see abilities.js); everything else is read in computeStats().
 */
export const CLASSES = {
  elf: {
    id: 'elf', name: 'Sylwen Nachtlaub', firstName: 'Sylwen', folk: 'Elfin', title: 'Waldläuferin', color: 0x7fc46a,
    ratings: { attack: 4, defense: 2, speed: 5, magic: 3 },
    desc: 'Schnell, leise, tödlich auf Distanz. Sylwen hält Feinde mit Pfeilen und Dornen fern und heilt mit dem Tau des Waldes.',
    base: { hp: 95, stamina: 110, atk: 11, def: 5, speed: 6.2, critChance: 0.12, critMult: 1.75, poise: 12 },
    perLevel: { hp: 10, stamina: 3, atk: 1.5, def: 0.75 },
    staminaRegen: 24, weapon: 'weapon_elf_1', armor: 'armor_elf_1',
    basic: {
      type: 'bow', range: 30, speed: 40, minDraw: 0.18, recover: 0.2, mult: 0.9, stagger: 8,
      chargeMin: 0.35, chargeFull: 1.05, chargedMult: 2.5, chargedPierce: 2, chargedStagger: 30, drawMove: 0.62,
      dagger: { clip: 'attack1', dur: 0.36, hit: 0.12, chain: 0.2, mult: 0.8, range: 2.0, arc: 2.2, step: 0.6, stagger: 10, knockback: 5, trigger: 1.9 },
    },
    block: { type: 'aim', moveMul: 0.45, critBonus: 0.25, dmgBonus: 0.15, speedBonus: 0.2 },
    dodge: { dist: 5.4, dur: 0.48, iframes: 0.36, cost: 20 },
    abilities: ['pfeilhagel', 'dornenranken', 'heilender_tau'],
    passives: [
      { id: 'leichtfuessig', name: 'Leichtfüßig', desc: 'Ausweichrollen kosten 15 % weniger Ausdauer.', effect: [fx('dodgeCostPct', -0.15)] },
      { id: 'jaegerinstinkt', name: 'Jägerinstinkt', desc: 'Voll aufgeladene Schüsse zeichnen ihr Ziel: Es erleidet 6 s lang 20 % mehr Schaden.', effect: [fx('huntersMark', 1)] },
    ],
    skillTree: [
      { id: 'schnelle_sehne', name: 'Schnelle Sehne', desc: '+6 % Angriff je Rang.', maxRank: 3, effect: [fx('atkPct', 0.06)] },
      { id: 'falkenauge', name: 'Falkenauge', desc: '+4 % Krit-Chance je Rang.', maxRank: 3, effect: [fx('crit', 0.04)] },
      { id: 'windschritt', name: 'Windschritt', desc: '+3 % Lauftempo und −8 % Ausweichkosten je Rang.', maxRank: 3, effect: [fx('speedPct', 0.03), fx('dodgeCostPct', -0.08)] },
      { id: 'durchschlag', name: 'Durchschlag', desc: 'Aufgeladene Schüsse: +15 % Schaden und durchbohren einen weiteren Feind je Rang.', maxRank: 2, requires: 'schnelle_sehne', effect: [fx('charged.damage', 0.15), fx('charged.pierce', 1)] },
      { id: 'zwillingspfeil', name: 'Zwillingspfeil', desc: '15 % Chance je Rang, dass ein schneller Schuss einen zweiten Pfeil löst.', maxRank: 2, requires: 'falkenauge', effect: [fx('basic.double', 0.15)] },
      { id: 'sturmhagel', name: 'Sturmhagel', desc: 'Pfeilhagel: +15 % Schaden und +8 % Radius je Rang.', maxRank: 3, effect: [fx('pfeilhagel.damage', 0.15), fx('pfeilhagel.radius', 0.08)] },
      { id: 'wuergedornen', name: 'Würgedornen', desc: 'Dornenranken: +20 % Schaden und 0,75 s längere Fessel je Rang.', maxRank: 2, effect: [fx('dornenranken.damage', 0.2), fx('dornenranken.root', 0.75)] },
      { id: 'morgentau', name: 'Morgentau', desc: 'Heilender Tau: +20 % Heilung je Rang und beflügelt die Geheilten für 4 s.', maxRank: 2, effect: [fx('heilender_tau.heal', 0.2), fx('heilender_tau.haste', 1)] },
      { id: 'waldsegen', name: 'Waldsegen', desc: 'Ab Stufe 10: −12 % Abklingzeiten und +25 Leben.', maxRank: 1, requires: 'morgentau', minLevel: 10, effect: [fx('cooldown', -0.12), fx('hp', 25)] },
    ],
  },

  dwarf: {
    id: 'dwarf', name: 'Hilka Erzhand', firstName: 'Hilka', folk: 'Zwergin', title: 'Runenkriegerin', color: 0xd08a3c,
    ratings: { attack: 3, defense: 5, speed: 2, magic: 3 },
    desc: 'Ein Bollwerk mit Axt und Schild. Hilka steht dort, wo es am schlimmsten ist, und weicht keinen Schritt.',
    base: { hp: 140, stamina: 120, atk: 12, def: 12, speed: 5.0, critChance: 0.05, critMult: 1.5, poise: 40 },
    perLevel: { hp: 14, stamina: 3, atk: 1.4, def: 1.1 },
    staminaRegen: 20, weapon: 'weapon_dwarf_1', armor: 'armor_dwarf_1',
    basic: {
      type: 'melee', kind: 'phys', sfx: 'swing',
      combo: [
        { clip: 'attack1', dur: 0.5, hit: 0.2, chain: 0.3, mult: 1.05, range: 2.3, arc: 2.3, step: 1.4, stagger: 14, knockback: 2 },
        { clip: 'attack2', dur: 0.5, hit: 0.2, chain: 0.3, mult: 1.15, range: 2.3, arc: 2.7, step: 1.4, stagger: 16, knockback: 2 },
        { clip: 'attack3', dur: 0.72, hit: 0.32, chain: 0.5, mult: 1.75, range: 2.6, arc: 3.2, step: 1.6, stagger: 30, knockback: 6, heavy: true },
      ],
    },
    heavy: { id: 'spaltschlag', name: 'Spaltschlag', clip: 'heavy', dur: 1.0, hit: 0.55, cost: 16, mult: 2.3, range: 2.8, arc: 1.7, step: 1.2, stagger: 45, knockback: 5, waveMult: 1.0, waveLength: 6.5, waveWidth: 2.6 },
    block: { type: 'shield', power: 0.92, arc: 3.5, cost: 0.4, perfect: 0.22, perfectStagger: 1.3, moveMul: 0.5 },
    dodge: { dist: 3.1, dur: 0.38, iframes: 0.32, cost: 16 },
    abilities: ['erdstoss', 'runenwall', 'axtwurf'],
    passives: [
      { id: 'standfest', name: 'Standfest', desc: 'Rückstoß wirkt nur halb so stark auf Hilka.', effect: [fx('knockResist', 0.5)] },
      { id: 'schildwacht', name: 'Schildwacht', desc: 'Ein perfekter Block stellt 15 Ausdauer wieder her.', effect: [fx('perfectStamina', 15)] },
    ],
    skillTree: [
      { id: 'erzhaut', name: 'Erzhaut', desc: '+3 Rüstung und +12 Leben je Rang.', maxRank: 3, effect: [fx('def', 3), fx('hp', 12)] },
      { id: 'wuchtschlag', name: 'Wuchtschlag', desc: '+6 % Angriff je Rang.', maxRank: 3, effect: [fx('atkPct', 0.06)] },
      { id: 'schildmeisterin', name: 'Schildmeisterin', desc: '−15 % Blockkosten und ein längeres Fenster für perfekte Blocks je Rang.', maxRank: 3, effect: [fx('blockCostPct', -0.15), fx('perfectWindow', 0.03)] },
      { id: 'nachbeben', name: 'Nachbeben', desc: 'Erdstoß: +12 % Radius und 0,4 s längere Betäubung je Rang.', maxRank: 2, requires: 'wuchtschlag', effect: [fx('erdstoss.radius', 0.12), fx('erdstoss.stun', 0.4)] },
      { id: 'runenglut', name: 'Runenglut', desc: 'Runenwall: +20 % Schaden und 1 s längere Dauer je Rang.', maxRank: 3, effect: [fx('runenwall.damage', 0.2), fx('runenwall.dur', 1)] },
      { id: 'weitwurf', name: 'Weitwurf', desc: 'Axtwurf: +20 % Schaden und 2 m mehr Reichweite je Rang.', maxRank: 2, effect: [fx('axtwurf.damage', 0.2), fx('axtwurf.range', 2)] },
      { id: 'zaehigkeit', name: 'Zähigkeit', desc: '+0,6 Leben pro Sekunde und +8 Ausdauer je Rang.', maxRank: 3, effect: [fx('regen', 0.6), fx('stamina', 8)] },
      { id: 'vergeltung', name: 'Vergeltung', desc: 'Nach einem perfekten Block verursachst du 4 s lang +25 % Schaden je Rang.', maxRank: 2, requires: 'schildmeisterin', effect: [fx('retaliate', 0.25)] },
      { id: 'bergkoenigin', name: 'Bergkönigin', desc: 'Ab Stufe 10: Spaltschlag trifft 25 % härter, +20 Standfestigkeit und +30 Leben.', maxRank: 1, requires: 'erzhaut', minLevel: 10, effect: [fx('heavy.damage', 0.25), fx('poise', 20), fx('hp', 30)] },
    ],
  },

  human: {
    id: 'human', name: 'Kael Rabenmark', firstName: 'Kael', folk: 'Mensch', title: 'Klingenmagier', color: 0xe0623a,
    ratings: { attack: 4, defense: 3, speed: 3, magic: 5 },
    desc: 'Klinge und Flamme im Gleichgewicht. Kael tanzt durch die Reihen der Feinde und lässt Feuer und Blitz für sich sprechen.',
    base: { hp: 146, stamina: 100, atk: 11.3, def: 13, speed: 5.6, critChance: 0.08, critMult: 1.6, poise: 22 },
    perLevel: { hp: 14.5, stamina: 3, atk: 1.4, def: 1.2 },
    staminaRegen: 22, weapon: 'weapon_human_1', armor: 'armor_human_1',
    basic: {
      type: 'melee', kind: 'phys', sfx: 'swing',
      combo: [
        { clip: 'attack1', dur: 0.38, hit: 0.14, chain: 0.22, mult: 0.75, range: 2.4, arc: 2.0, step: 1.6, stagger: 10, knockback: 1.5 },
        { clip: 'attack2', dur: 0.38, hit: 0.14, chain: 0.22, mult: 0.8, range: 2.4, arc: 2.2, step: 1.6, stagger: 10, knockback: 1.5 },
        { clip: 'attack3', dur: 0.62, hit: 0.26, chain: 0.42, mult: 1.35, range: 2.8, arc: 1.3, step: 4.2, stagger: 24, knockback: 4, heavy: true },
      ],
    },
    heavy: { id: 'flammenstoss', name: 'Flammenstoß', clip: 'heavy', dur: 0.9, hit: 0.48, cost: 14, mult: 1.5, range: 3.4, arc: 1.0, step: 3.4, stagger: 35, knockback: 4, waveMult: 1.0, waveLength: 5.5, waveWidth: 1.8 },
    block: { type: 'parry', power: 0.82, arc: 2.6, cost: 0.25, perfect: 0.15, perfectStagger: 0.9, moveMul: 0.6 },
    dodge: { dist: 4.4, dur: 0.38, iframes: 0.33, cost: 18 },
    abilities: ['flammenklinge', 'kettenblitz', 'feuerring'],
    passives: [
      { id: 'kampfrausch', name: 'Kampfrausch', desc: 'Trifft der dritte Schlag einer Kombo, stellt er 8 Ausdauer und etwas Leben wieder her.', effect: [fx('comboStamina', 8), fx('comboHeal', 0.012)] },
      { id: 'glutherz', name: 'Glutherz', desc: 'Brennende Feinde erleiden 10 % mehr Schaden von Kael.', effect: [fx('burnBonus', 0.1)] },
    ],
    skillTree: [
      { id: 'klingentanz', name: 'Klingentanz', desc: '+5 % Angriff je Rang.', maxRank: 3, effect: [fx('atkPct', 0.05)] },
      { id: 'funkenflug', name: 'Funkenflug', desc: '+8 % Feuerschaden je Rang.', maxRank: 3, effect: [fx('fireDmgPct', 0.08)] },
      { id: 'reflexe', name: 'Reflexe', desc: '+3 % Krit-Chance und −8 % Ausweichkosten je Rang.', maxRank: 3, effect: [fx('crit', 0.03), fx('dodgeCostPct', -0.08)] },
      { id: 'glutklinge', name: 'Glutklinge', desc: 'Flammenklinge: 3 s länger und +10 % Bonusschaden je Rang.', maxRank: 2, requires: 'funkenflug', effect: [fx('flammenklinge.dur', 3), fx('flammenklinge.bonus', 0.1)] },
      { id: 'gewitter', name: 'Gewitter', desc: 'Kettenblitz: +20 % Schaden und ein zusätzlicher Sprung je Rang.', maxRank: 2, effect: [fx('kettenblitz.damage', 0.2), fx('kettenblitz.jumps', 1)] },
      { id: 'glutschild', name: 'Glutschild', desc: 'Feuerring: +10 % Radius je Rang, und sein Hitzeschild fängt weitere 12 % deines Lebens je Rang ab.', maxRank: 2, effect: [fx('feuerring.radius', 0.1), fx('feuerring.shield', 0.12)] },
      { id: 'ausdauer', name: 'Langer Atem', desc: '+10 Ausdauer und +8 % Ausdauerregeneration je Rang.', maxRank: 3, effect: [fx('stamina', 10), fx('staminaRegenPct', 0.08)] },
      { id: 'riposte', name: 'Riposte', desc: 'Nach einer perfekten Parade verursachst du 4 s lang +20 % Schaden je Rang.', maxRank: 2, requires: 'reflexe', effect: [fx('retaliate', 0.2)] },
      { id: 'aschenphoenix', name: 'Aschenphönix', desc: 'Ab Stufe 10: −10 % Abklingzeiten und 4 % Lebensraub.', maxRank: 1, requires: 'glutklinge', minLevel: 10, effect: [fx('cooldown', -0.1), fx('lifesteal', 0.04)] },
    ],
  },
};

/** Total ranks a tree can absorb (for UI). */
export function treeSize(classId) {
  return CLASSES[classId].skillTree.reduce((n, s) => n + s.maxRank, 0);
}

/** @returns {object|null} skill node of a class */
export function getSkill(classId, skillId) {
  return CLASSES[classId]?.skillTree.find((s) => s.id === skillId) ?? null;
}

function addEffects(mods, effects, rank) {
  for (let i = 0; i < effects.length; i++) {
    const e = effects[i];
    mods[e.k] = (mods[e.k] ?? 0) + e.v * rank;
  }
}

/**
 * Sum every modifier that applies to a profile: passives, skill ranks, equipped items.
 * @param {object} profile G.profile shape
 * @returns {Object<string, number>} mod key → summed value
 */
export function collectMods(profile) {
  const cls = CLASSES[profile?.classId] ?? CLASSES.human;
  const mods = {};
  for (const p of cls.passives) addEffects(mods, p.effect, 1);
  const skills = profile?.skills ?? {};
  for (const node of cls.skillTree) {
    const rank = Math.min(node.maxRank, skills[node.id] ?? 0);
    if (rank > 0) addEffects(mods, node.effect, rank);
  }
  const eq = profile?.equipment;
  if (eq) {
    for (const slot in eq) {
      const item = ITEMS[eq[slot]];
      if (!item || (item.classes && !item.classes.includes(cls.id))) continue;
      for (const k in item.mods) mods[k] = (mods[k] ?? 0) + item.mods[k];
      if (item.special) for (const k in item.special) mods[k] = (mods[k] ?? 0) + item.special[k];
    }
  }
  return mods;
}

/**
 * The single place where base stats, level growth and all mods become final hero numbers.
 * @param {object} [profile=G.profile]
 * @returns {object} {classId, level, hpMax, staminaMax, atk, def, speed, critChance, critMult, poise, staminaRegen,
 *   hpRegen, cooldownMul, lifesteal, potionMul, xpMul, goldMul, dodgeCostMul, blockCostMul, knockResist, emberGain,
 *   resist:{kind:mult}, dmgMul:{kind:mult}, mods}
 */
export function computeStats(profile = G.profile) {
  const cls = CLASSES[profile?.classId] ?? CLASSES.human;
  const lvl = clamp(profile?.level ?? 1, 1, 20) - 1;
  const m = collectMods(profile);
  const g = (k) => m[k] ?? 0;
  const b = cls.base, pl = cls.perLevel;
  return {
    classId: cls.id, level: lvl + 1,
    hpMax: Math.round(b.hp + pl.hp * lvl + g('hp')),
    staminaMax: Math.round(b.stamina + pl.stamina * lvl + g('stamina')),
    atk: (b.atk + pl.atk * lvl + g('atk')) * (1 + g('atkPct')),
    def: b.def + pl.def * lvl + g('def'),
    speed: (b.speed + g('speed')) * (1 + g('speedPct')),
    critChance: clamp(b.critChance + g('crit'), 0, 0.75),
    critMult: b.critMult + g('critMult'),
    poise: b.poise + lvl * 0.8 + g('poise'),
    staminaRegen: cls.staminaRegen * (1 + g('staminaRegenPct')),
    hpRegen: g('regen'),
    cooldownMul: clamp(1 + g('cooldown'), 0.5, 1.5),
    lifesteal: g('lifesteal'),
    potionMul: 1 + g('potionPower'),
    xpMul: 1 + g('xpPct'),
    goldMul: 1 + g('goldPct'),
    dodgeCostMul: clamp(1 + g('dodgeCostPct'), 0.4, 1.5),
    blockCostMul: clamp(1 + g('blockCostPct'), 0.3, 1.5),
    knockResist: clamp(g('knockResist'), 0, 0.9),
    emberGain: 1 + g('emberGain'),
    resist: {
      fire: clamp(1 - g('resFire'), 0.2, 1), frost: clamp(1 - g('resFrost'), 0.2, 1),
      shadow: clamp(1 - g('resShadow'), 0.2, 1), nature: clamp(1 - g('resNature'), 0.2, 1),
    },
    dmgMul: {
      phys: 1 + g('physDmgPct') + g('dmgPct'), fire: 1 + g('fireDmgPct') + g('dmgPct'), nature: 1 + g('natureDmgPct') + g('dmgPct'),
      light: 1 + g('lightDmgPct') + g('dmgPct'), frost: 1 + g('dmgPct'), shadow: 1 + g('dmgPct'),
    },
    mods: m,
  };
}
