// Equipment: item registry, inventory operations on G.profile, merchant stock and loot rolls.
// Item effects are flat {key: number} maps (`mods` + `special`) that classes.js sums with skills and passives.
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';

export const SLOTS = ['weapon', 'armor', 'trinket'];
export const SLOT_NAMES = { weapon: 'Waffe', armor: 'Rüstung', trinket: 'Talisman' };

export const RARITY = {
  common:    { id: 'common',    name: 'Gewöhnlich',  color: '#b9b2a3', price: 30,  rank: 0 },
  uncommon:  { id: 'uncommon',  name: 'Ungewöhnlich', color: '#7fbf6a', price: 80,  rank: 1 },
  rare:      { id: 'rare',      name: 'Selten',      color: '#5aa7e0', price: 180, rank: 2 },
  epic:      { id: 'epic',      name: 'Episch',      color: '#b77be6', price: 380, rank: 3 },
  legendary: { id: 'legendary', name: 'Legendär',    color: '#f0a63c', price: 800, rank: 4 },
};

/**
 * German label per numeric effect key as [label, isPercent] — the shape the menus use (assign it to G.modLabels).
 * Flat keys are plain numbers, percent keys are fractions (0.05 = 5 %).
 */
export const MOD_LABELS = {
  atk: ['Angriff', false], def: ['Rüstung', false], hp: ['Leben', false], stamina: ['Ausdauer', false],
  poise: ['Standfestigkeit', false], regen: ['Leben pro Sekunde', false], speed: ['Lauftempo', false],
  crit: ['Krit-Chance', true], critMult: ['Krit-Schaden', true], staminaRegenPct: ['Ausdauerregeneration', true],
  cooldown: ['Abklingzeit', true], lifesteal: ['Lebensraub', true], potionPower: ['Trankwirkung', true],
  xpPct: ['Erfahrung', true], goldPct: ['Goldfund', true], emberGain: ['Glutaufladung', true],
  dodgeCostPct: ['Ausweichkosten', true], blockCostPct: ['Blockkosten', true],
  fireDmgPct: ['Feuerschaden', true], natureDmgPct: ['Naturschaden', true], lightDmgPct: ['Lichtschaden', true],
  physDmgPct: ['Waffenschaden', true], dmgPct: ['Schaden', true],
  resFire: ['Feuerresistenz', true], resFrost: ['Frostresistenz', true], resShadow: ['Schattenresistenz', true],
  resNature: ['Naturresistenz', true],
  thornsPct: ['Dornen', true], killHealPct: ['Leben pro besiegtem Feind', true],
  lowHpAtkPct: ['Schaden bei wenig Leben', true], fullHpDmgPct: ['Schaden gegen unverletzte Feinde', true],
};
/** Sentences for on/off effects; these live in an item's `special` map and lead its description. */
export const SPECIAL_TEXT = {
  critBleed: 'Kritische Treffer lassen Feinde bluten.',
  chillAura: 'Wer dich im Nahkampf trifft, wird verlangsamt.',
  secondWind: 'Rettet dich einmal pro Kapitel vor dem Tod.',
};

/** '+6 Angriff', '−10 % Abklingzeit' … for a numeric effect; the full sentence for an on/off effect. */
function effectLine(key, v) {
  if (SPECIAL_TEXT[key]) return SPECIAL_TEXT[key];
  const [label, pct] = MOD_LABELS[key];
  const abs = Math.abs(v);
  const num = pct ? `${Math.round(abs * 100)} %` : String(Math.round(abs * 10) / 10).replace('.', ',');
  return `${v > 0 ? '+' : '−'}${num} ${label}`;
}

/**
 * Build an item: numeric effects become `mods` (stat chips in the menus), on/off effects become `special` and are
 * spelled out at the start of the description; the price follows from rarity and tier.
 */
function makeItem(slot, id, tier, name, rarity, effects, lore, o = {}) {
  const mods = {}, special = {}, lines = [];
  for (const key in effects) {
    if (SPECIAL_TEXT[key]) { special[key] = effects[key]; lines.push(SPECIAL_TEXT[key]); } else mods[key] = effects[key];
  }
  return {
    id, name, slot, rarity, tier, mods, special: lines.length ? special : null, lore, desc: lines.length ? `${lines.join(' ')} ${lore}` : lore,
    ...(o.cls ? { classes: [o.cls] } : null),
    price: Math.round(RARITY[rarity].price * (0.7 + tier * 0.3)),
    drop: o.boss ? 'boss' : 'any', shop: !o.boss,       // boss trophies are never sold by the merchant
  };
}
const W = (id, cls, tier, name, rarity, effects, lore) => makeItem('weapon', id, tier, name, rarity, effects, lore, { cls });
const A = (id, cls, tier, name, rarity, effects, lore) => makeItem('armor', id, tier, name, rarity, effects, lore, { cls });
const T = (id, tier, name, rarity, effects, lore, o) => makeItem('trinket', id, tier, name, rarity, effects, lore, o);

const LIST = [
  // Bows (Sylwen)
  W('weapon_elf_1', 'elf', 1, 'Eschenbogen', 'common', { atk: 2 }, 'Ein schlichter Jagdbogen aus dem Flüsterwald. Verlässlich wie ein alter Freund.'),
  W('weapon_elf_2', 'elf', 2, 'Bogen der Dämmerwacht', 'uncommon', { atk: 6, crit: 0.03 }, 'Getragen von den Spähern, die als Erste das Verlöschen kommen sahen.'),
  W('weapon_elf_3', 'elf', 3, 'Silberlaubbogen', 'rare', { atk: 11, crit: 0.05, speed: 0.2 }, 'Aus dem Holz eines Silberlaubbaums, der freiwillig einen Ast gab.'),
  W('weapon_elf_4', 'elf', 4, 'Mondsehne', 'epic', { atk: 17, crit: 0.07, natureDmgPct: 0.1 }, 'Die Sehne ist aus Mondlicht geflochten, sagt man in Glockenhain. Sie summt bei Nacht.'),
  W('weapon_elf_5', 'elf', 5, 'Morgenlied', 'legendary', { atk: 25, crit: 0.1, critMult: 0.2, physDmgPct: 0.06 }, 'Jeder Pfeil klingt wie der erste Vogel nach einer langen Nacht.'),
  // Axes (Hilka)
  W('weapon_dwarf_1', 'dwarf', 1, 'Schürferbeil', 'common', { atk: 2 }, 'Halb Werkzeug, halb Waffe. Hat schon mehr Fels als Feinde gespalten.'),
  W('weapon_dwarf_2', 'dwarf', 2, 'Gratbrecher', 'uncommon', { atk: 6, poise: 6 }, 'Schwer genug, um einen Wegelagerer samt Schild umzuwerfen.'),
  W('weapon_dwarf_3', 'dwarf', 3, 'Runenaxt von Tiefenhall', 'rare', { atk: 11, def: 3, blockCostPct: -0.08 }, 'Die Runen im Blatt glimmen, wenn Fahle in der Nähe sind.'),
  W('weapon_dwarf_4', 'dwarf', 4, 'Erzgrimm', 'epic', { atk: 17, hp: 30, poise: 8 }, 'Geschmiedet im Zorn über die erloschenen Essen der Erzhand-Sippe.'),
  W('weapon_dwarf_5', 'dwarf', 5, 'Glutspalter', 'legendary', { atk: 25, physDmgPct: 0.06, lifesteal: 0.03, poise: 10 }, 'In der Schneide wohnt ein Funke der Herdglut. Sie wird nie stumpf und nie kalt.'),
  // Swords (Kael)
  W('weapon_human_1', 'human', 1, 'Wachschwert', 'common', { atk: 2 }, 'Standardklinge der Rabenmark-Wache. Ein wenig schartig, aber ehrlich.'),
  W('weapon_human_2', 'human', 2, 'Grenzerklinge', 'uncommon', { atk: 6, stamina: 10 }, 'Leicht und ausgewogen – gemacht für lange Märsche und kurze Kämpfe.'),
  W('weapon_human_3', 'human', 3, 'Rabenstahl', 'rare', { atk: 11, crit: 0.04, staminaRegenPct: 0.08 }, 'Dunkler Stahl mit blauem Schimmer. Schneidet lautlos.'),
  W('weapon_human_4', 'human', 4, 'Funkenzunge', 'epic', { atk: 17, fireDmgPct: 0.12, crit: 0.03 }, 'Die Klinge leckt nach Flammen, sobald Magie durch sie fließt.'),
  W('weapon_human_5', 'human', 5, 'Tagbringer', 'legendary', { atk: 25, crit: 0.06, cooldown: -0.1, lightDmgPct: 0.1 }, 'Man sagt, ihr erster Träger habe mit ihr eine Nacht in zwei Hälften geteilt.'),
  // Armour
  A('armor_elf_1', 'elf', 1, 'Waldläuferleder', 'common', { def: 3, hp: 10 }, 'Weiches Leder in den Farben des Unterholzes.'),
  A('armor_elf_2', 'elf', 2, 'Schattenlaubgewand', 'rare', { def: 7, hp: 25, dodgeCostPct: -0.1 }, 'Raschelt nicht, selbst wenn man durch trockenes Laub rollt.'),
  A('armor_elf_3', 'elf', 3, 'Sternenweberkleid', 'epic', { def: 12, hp: 45, speed: 0.3, resShadow: 0.15 }, 'Gewebt in Glockenhain, in Nächten, als es noch Sterne gab.'),
  A('armor_dwarf_1', 'dwarf', 1, 'Schürfer-Kettenhemd', 'common', { def: 5, hp: 15 }, 'Klirrt gemütlich. Hält mehr aus, als es aussieht.'),
  A('armor_dwarf_2', 'dwarf', 2, 'Runenplatte', 'rare', { def: 11, hp: 35, poise: 10 }, 'Jede Platte trägt den Namen einer Ahnin. Sie stehen alle hinter dir.'),
  A('armor_dwarf_3', 'dwarf', 3, 'Bergköniginnenharnisch', 'epic', { def: 18, hp: 60, blockCostPct: -0.15, resFrost: 0.15 }, 'Ein Harnisch, der Lawinen überdauert hat.'),
  A('armor_human_1', 'human', 1, 'Gefüttertes Wams', 'common', { def: 4, hp: 12 }, 'Warm, fest vernäht und mit vielen Taschen.'),
  A('armor_human_2', 'human', 2, 'Rabenmark-Brigantine', 'rare', { def: 9, hp: 30, stamina: 10 }, 'Stahlplättchen unter dunklem Tuch – die Rüstung der Klingenmagier.'),
  A('armor_human_3', 'human', 3, 'Aschenfeste Rüstung', 'epic', { def: 15, hp: 50, resFire: 0.2, cooldown: -0.05 }, 'Im Feuer von Aldenthal gehärtet. Sie hat gelernt, nicht zu brennen.'),
  // Trinkets
  T('flask_moss', 1, 'Glutmoos-Flakon', 'common', { potionPower: 0.3 }, 'Ein Fingerhut Glutmoos im Trank wärmt bis in die Zehen.'),
  T('coin_lucky', 1, 'Glückspfennig', 'common', { goldPct: 0.25, xpPct: 0.05 }, 'Er landet immer auf der richtigen Seite. Meistens.'),
  T('ring_glimmer', 1, 'Glimmerring', 'uncommon', { crit: 0.05 }, 'Ein schmaler Ring, der im Dunkeln einen Hauch von Licht hält.'),
  T('charm_wolf', 1, 'Wolfszahnkette', 'uncommon', { atk: 2, critBleed: 1 }, 'Zähne eines Fahlwolfs – sie sind immer noch scharf.'),
  T('vial_oil', 1, 'Phiole mit Laternenöl', 'uncommon', { emberGain: 0.35 }, 'Milo schwört, dass die Herdglut damit schneller Atem holt.'),
  T('ring_thorn', 2, 'Dornenring', 'uncommon', { thornsPct: 0.2, def: 2 }, 'Wer zuschlägt, sticht sich.'),
  T('stone_ward', 2, 'Wachtstein', 'rare', { def: 4, hp: 25 }, 'Ein Splitter aus dem Sockel eines alten Wachfeuers.'),
  T('amulet_ember', 2, 'Glutstein-Amulett', 'rare', { dmgPct: 0.04, emberGain: 0.2 }, 'Der Stein ist handwarm, egal wie kalt die Nacht wird.'),
  T('claw_alpha', 2, 'Fang des Rudelvaters', 'rare', { fullHpDmgPct: 0.3, crit: 0.03 }, 'Der erste Biss entscheidet die Jagd.', { boss: true }),
  T('pendant_frost', 3, 'Frostkern-Anhänger', 'rare', { chillAura: 1, resFrost: 0.25 }, 'Ein Tropfen ewigen Eises, in Silber gefasst.'),
  T('brooch_wind', 3, 'Windspange', 'rare', { speed: 0.35, dodgeCostPct: -0.15 }, 'Vom Sturmgrat. Sie zerrt ständig am Umhang.'),
  T('band_blood', 3, 'Rotdorn-Band', 'rare', { killHealPct: 0.04, atk: 3 }, 'Das Abzeichen der alten Zollwache. Innen hat jemand eine Ente eingestickt.', { boss: true }),
  T('seal_warden', 4, 'Siegel des Erzwächters', 'epic', { cooldown: -0.12, regen: 1 }, 'Vharens Siegel. Er vergisst es immer, sagt Mirle.'),
  T('lens_star', 4, 'Sternsplitter-Linse', 'epic', { critMult: 0.3, dmgPct: 0.05 }, 'Durch sie betrachtet hat jeder Feind eine schwache Stelle.'),
  T('feather_ash', 4, 'Aschenfeder', 'epic', { secondWind: 1, resFire: 0.1 }, 'Sie zerfällt nie ganz – und wer sie trägt, auch nicht.', { boss: true }),
  T('heart_dusk', 5, 'Dämmerherz', 'legendary', { lowHpAtkPct: 0.3, lifesteal: 0.05 }, 'Ein kalter Stein, der schlägt. Er gehört niemandem – noch nicht.', { boss: true }),
];

/** Ids of the real items. */
export const ITEM_IDS = LIST.map((it) => it.id);
/**
 * Item registry by id. Besides the real items it holds class-neutral reward ids for chapter data
 * (`weapon_t1`…`weapon_t5`, `armor_t1`…`armor_t3`, marked `alias: true`): granting one hands out the hero's own gear.
 */
export const ITEMS = Object.fromEntries(LIST.map((it) => [it.id, it]));
for (const [slot, tiers, noun] of [['weapon', 5, 'Waffe'], ['armor', 3, 'Rüstung']]) {
  for (let tier = 1; tier <= tiers; tier++) {
    const id = `${slot}_t${tier}`;
    ITEMS[id] = {
      id, alias: true, name: `${noun} (Stufe ${tier})`, lore: '', desc: `Wird zur passenden ${noun} deines Beschützers.`,
      slot, rarity: ITEMS[`${slot}_elf_${tier}`].rarity, tier, mods: {}, special: null, price: 0, drop: 'none', shop: false,
    };
  }
}

const profile = () => G.profile;
const classOf = (classId) => classId ?? G.profile?.classId ?? 'human';

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Highest gear tier a chapter (0-based index) should hand out: {weapon, armor, trinket}. */
export function tiersForChapter(chapterIndex) {
  const ci = clamp(chapterIndex | 0, 0, 9);
  return { weapon: clamp(1 + Math.floor((ci + 1) / 2), 1, 5), armor: clamp(1 + Math.floor(ci / 3), 1, 3), trinket: clamp(1 + Math.floor(ci / 2), 1, 5) };
}

/**
 * Resolve an id written by content authors to a real item id. Accepts exact ids, the class-neutral aliases
 * `weapon_tN` / `armor_tN` (tier N) and `weapon` / `armor` (tier fitting the chapter), and maps unknown ids
 * deterministically to a fitting trinket so a reward is never lost.
 * @returns {string|null}
 */
export function resolveItemId(id, classId, chapterIndex) {
  if (!id) return null;
  if (ITEMS[id] && !ITEMS[id].alias) return id;
  const cls = classOf(classId);
  const ci = chapterIndex ?? G.profile?.chapterIndex ?? 0;
  const tiers = tiersForChapter(ci);
  const m = /^(weapon|armor)(?:_t(\d))?$/.exec(id);
  if (m) {
    const max = m[1] === 'weapon' ? 5 : 3;
    const tier = clamp(m[2] ? Number(m[2]) : tiers[m[1]], 1, max);
    return `${m[1]}_${cls}_${tier}`;
  }
  const pool = LIST.filter((it) => it.slot === 'trinket' && it.tier <= tiers.trinket + 1);
  const owned = G.profile?.inventory ?? [];
  const fresh = pool.filter((it) => !owned.includes(it.id));
  const from = fresh.length ? fresh : pool;
  return from[hashString(id) % from.length].id;
}

/** @returns {object|null} item definition (aliases resolved) */
export function getItem(id) { return ITEMS[resolveItemId(id)] ?? null; }

/** @returns {boolean} whether the class may equip the item */
export function canEquip(id, classId) {
  const it = ITEMS[id];
  return !!it && (!it.classes || it.classes.includes(classOf(classId)));
}

/** Rough strength score used for auto-equip and for sorting. */
export function itemPower(id) {
  const it = ITEMS[id];
  return it ? it.tier * 10 + RARITY[it.rarity].rank : -1;
}

/** Merchant price. */
export function buyPrice(id) {
  return ITEMS[id]?.price ?? 0;
}

/** Gold received when selling. */
export function sellValue(id) { return Math.round(buyPrice(id) * 0.4); }

/** Player-facing German lines for every effect of an item, e.g. ['+11 Angriff', '+5 % Krit-Chance']. */
export function modLines(idOrItem) {
  const it = typeof idOrItem === 'string' ? ITEMS[idOrItem] : idOrItem;
  const lines = [];
  if (!it) return lines;
  for (const key in it.mods) lines.push(effectLine(key, it.mods[key]));
  if (it.special) for (const key in it.special) lines.push(effectLine(key, it.special[key]));
  return lines;
}

function refreshPlayer() { G.player?.applyStats?.(); }

/** Add an item to the inventory, see giveItem. @returns {object|null} the item definition, also when it was a duplicate */
export function grantItem(id, o) { return giveItem(id, o)?.item ?? null; }

/**
 * Add an item to the inventory. Duplicates turn into gold. Emits item:picked for new items.
 * @param {string} id item id or alias
 * @param {{silent?:boolean, autoEquip?:boolean}} [o] autoEquip (default true): equip when the slot is empty or the item is stronger
 * @returns {{item:object, duplicateGold:number}|null} the item and the gold paid because the hero already owned it (0 = new),
 *   or null without a profile / for an unusable id
 */
export function giveItem(id, o = {}) {
  const p = profile();
  const it = ITEMS[resolveItemId(id)];
  if (!p || !it) return null;
  p.inventory ??= []; p.equipment ??= { weapon: null, armor: null, trinket: null };
  if (p.inventory.includes(it.id)) {
    const gold = sellValue(it.id);
    p.gold = (p.gold ?? 0) + gold;
    if (!o.silent) { G.ui?.toast?.(`${it.name} besitzt du schon – ${gold} Gold erhalten`, { icon: 'gold' }); G.audio?.playSfx?.('gold'); }
    return { item: it, duplicateGold: gold };
  }
  p.inventory.push(it.id);
  let equipped = false;
  if (o.autoEquip !== false && canEquip(it.id, p.classId)) {
    const cur = p.equipment[it.slot];
    if (!cur || itemPower(it.id) > itemPower(cur)) { p.equipment[it.slot] = it.id; equipped = true; refreshPlayer(); }
  }
  if (!o.silent) {
    G.ui?.toast?.(`Erhalten: ${it.name}${equipped ? ' (angelegt)' : ''}`, { icon: 'item' });
    G.audio?.playSfx?.('pickup');
  }
  G.events.emit('item:picked', { item: it, equipped });
  return { item: it, duplicateGold: 0 };
}

/**
 * What a reward really brought, as short German phrases for a toast.
 * @param {{xp?:number, gold?:number, potions?:number, item?:string|null}} reward what was offered
 * @param {{potions?:number, itemName?:string|null, item?:object|null, duplicateGold?:number}|null} given result of G.game.grant
 * @returns {string[]}
 */
export function rewardLines(reward, given) {
  const lines = [], potions = given?.potions ?? reward.potions;
  if (reward.xp) lines.push(`+${reward.xp} EP`);
  if (reward.gold) lines.push(`+${reward.gold} Gold`);
  if (potions) lines.push(potions === 1 ? '+1 Heiltrank' : `+${potions} Heiltränke`);
  else if (reward.potions) lines.push(`Heiltränke: Tasche voll (${MAX_POTIONS})`);
  const name = given?.itemName ?? given?.item?.name ?? 'ein neuer Gegenstand';
  if (given?.duplicateGold) lines.push(`${name} besitzt du schon: +${given.duplicateGold} Gold`);
  else if (reward.item) lines.push(`Erhalten: ${name}`);
  return lines;
}

/** Equip an owned item. @returns {boolean} success */
export function equip(id) {
  const p = profile();
  const it = ITEMS[id];
  if (!p || !it || !p.inventory?.includes(id) || !canEquip(id, p.classId)) return false;
  p.equipment ??= { weapon: null, armor: null, trinket: null };
  p.equipment[it.slot] = id;
  refreshPlayer();
  G.audio?.playSfx?.('ui_confirm');
  return true;
}

/** Empty a slot. @returns {boolean} whether something was unequipped */
export function unequip(slot) {
  const p = profile();
  if (!p?.equipment?.[slot]) return false;
  p.equipment[slot] = null;
  refreshPlayer();
  return true;
}

/** @returns {boolean} whether the item sits in an equipment slot */
export function isEquipped(id) {
  const eq = profile()?.equipment;
  return !!eq && (eq.weapon === id || eq.armor === id || eq.trinket === id);
}

/** Sell an owned, unequipped item. @returns {number} gold received (0 = refused) */
export function sellItem(id) {
  const p = profile();
  if (!p || !ITEMS[id] || isEquipped(id)) return 0;
  const i = p.inventory?.indexOf(id) ?? -1;
  if (i < 0) return 0;
  p.inventory.splice(i, 1);
  const gold = sellValue(id);
  p.gold = (p.gold ?? 0) + gold;
  G.audio?.playSfx?.('gold');
  return gold;
}

/** Price of one healing potion at the merchant of a chapter. */
export function potionPrice(chapterIndex = G.profile?.chapterIndex ?? 0) { return 25 + 5 * clamp(chapterIndex | 0, 0, 9); }
export const MAX_POTIONS = 5;

/** Buy an item (id) or a potion ('potion'). @returns {boolean} success */
export function buyItem(id) {
  const p = profile();
  if (!p) return false;
  if (id === 'potion') {
    const price = potionPrice();
    if ((p.gold ?? 0) < price || (p.potions ?? 0) >= MAX_POTIONS) return false;
    p.gold -= price; p.potions = (p.potions ?? 0) + 1;
    G.audio?.playSfx?.('gold');
    return true;
  }
  const it = ITEMS[id];
  const price = buyPrice(id);
  if (!it || (p.gold ?? 0) < price || p.inventory?.includes(id)) return false;
  p.gold -= price;
  grantItem(id, { silent: true });
  G.audio?.playSfx?.('gold');
  return true;
}

/**
 * What the camp merchant offers after a chapter.
 * @param {number} chapterIndex 0-based index of the chapter just played
 * @param {string} [classId]
 * @returns {{id:string, kind:'item'|'potion', price:number, owned:boolean}[]}
 */
export function merchantStock(chapterIndex = G.profile?.chapterIndex ?? 0, classId) {
  const cls = classOf(classId);
  const ci = clamp(chapterIndex | 0, 0, 9);
  const tiers = tiersForChapter(ci);
  const owned = G.profile?.inventory ?? [];
  const ids = [];
  const weaponTier = Math.min(tiers.weapon, ci >= 8 ? 5 : 4);
  ids.push(`weapon_${cls}_${weaponTier}`);
  if (weaponTier > 1 && !owned.includes(`weapon_${cls}_${weaponTier - 1}`)) ids.push(`weapon_${cls}_${weaponTier - 1}`);
  ids.push(`armor_${cls}_${tiers.armor}`);
  const trinkets = LIST.filter((it) => it.slot === 'trinket' && it.drop !== 'boss' && it.tier <= tiers.trinket);
  for (let i = 0; i < Math.min(3, trinkets.length); i++) {
    const pick = trinkets[(ci * 3 + i * 2 + hashString(cls)) % trinkets.length].id;
    if (!ids.includes(pick)) ids.push(pick);
  }
  const stock = ids.map((id) => ({ id, kind: 'item', price: buyPrice(id), owned: owned.includes(id) }));
  stock.push({ id: 'potion', kind: 'potion', price: potionPrice(ci), owned: false });
  return stock;
}

/**
 * Roll what a defeated enemy leaves behind.
 * @param {string|object} enemyType type id or definition {gold?, loot?:string[], boss?, elite?}
 * @param {number} chapterIndex 0-based
 * @param {() => number} [rng=Math.random]
 * @returns {{gold:number, potions:number, item:string|null}}
 */
export function rollLoot(enemyType, chapterIndex = 0, rng = Math.random) {
  const def = typeof enemyType === 'object' && enemyType ? enemyType : NO_DEF;
  const ci = clamp(chapterIndex | 0, 0, 9);
  const boss = def.boss === true, elite = def.elite === true;
  const baseGold = def.gold ?? (boss ? 60 + ci * 20 : 3 + ci * 1.5);
  const gold = Math.round(baseGold * (0.7 + rng() * 0.6) * (elite ? 2 : 1));
  const potions = boss || rng() < (elite ? 0.2 : 0.05) ? 1 : 0;
  let item = null;
  const chance = boss ? 1 : elite ? 0.15 : 0.03;
  if (rng() < chance) {
    const owned = G.profile?.inventory ?? [];
    if (Array.isArray(def.loot) && def.loot.length && (boss || rng() < 0.5)) {
      const ids = def.loot.map((id) => resolveItemId(id, undefined, ci)).filter((id) => id && !owned.includes(id));
      if (ids.length) item = ids[Math.floor(rng() * ids.length)];
    }
    if (!item) {
      const cls = classOf();
      const tiers = tiersForChapter(ci);
      const pool = LIST.filter((it) => !owned.includes(it.id) && (!it.classes || it.classes.includes(cls)) &&
        it.tier <= tiers[it.slot] + (boss ? 1 : 0) && it.tier >= tiers[it.slot] - 1 && (boss || it.drop !== 'boss'));
      if (pool.length) item = pool[Math.floor(rng() * pool.length)].id;
    }
  }
  return { gold, potions, item };
}
const NO_DEF = {};
