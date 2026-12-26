// Experience, levels, skill points and kill rewards. Operates on G.profile and refreshes G.player.
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { CLASSES, getSkill } from './classes.js';
import { rollLoot, grantItem, equip, unequip, sellItem, buyItem, merchantStock, MAX_POTIONS } from './items.js';

export const LEVEL_CAP = 20;

/** Balancing knobs for the integrator: kill XP = base × killScale × level factors. */
export const XP_TUNING = { killScale: 1, perEnemyLevel: 0.2, bossMul: 6, eliteMul: 2.2, defaultKillXp: 10 };

/**
 * XP needed to advance from `level` to `level + 1` (≈ 18 700 XP in total for level 20). Fitted to what the ten chapters
 * really give (story, kills, some secrets): the hero starts them at about level 1, 3, 4, 6, 8, 10, 12, 14, 16 and 18.
 */
export function xpNeeded(level) {
  const l = clamp(level, 1, LEVEL_CAP) - 1;
  return 130 + 95 * l;
}

/**
 * Create the progression system (assign to G.progression). Listens to actor:died for kill rewards.
 * @returns {object} {addXp, addGold, xpToNext, progress01/xpProgress, xpForLevel, canSpend, spendSkill, respec, skillRank,
 *   spentPoints, killXp, grantItem, equip, unequip, sellItem, buyItem, merchantStock, dispose}
 */
export function createProgression() {
  const off = G.events.on('actor:died', onDied);
  const fxPos = { x: 0, y: 0, z: 0 };

  function refresh(fullHeal) {
    const p = G.player;
    if (!p?.applyStats) return;
    p.applyStats();
    if (fullHeal && p.alive) { p.hp = p.hpMax; p.stamina = p.staminaMax; }
  }

  /**
   * Grant experience; handles (multiple) level-ups.
   * @param {number} n raw amount (the hero's XP bonus is applied here)
   * @param {{silent?:boolean}} [o]
   * @returns {number} levels gained
   */
  function addXp(n, o) {
    const pr = G.profile;
    if (!pr || !(n > 0)) return 0;
    const amount = Math.max(1, Math.round(n * (G.player?.derived?.xpMul ?? 1)));
    G.events.emit('player:xp', { amount });
    if (pr.level >= LEVEL_CAP) { pr.xp = 0; return 0; }
    pr.xp += amount;
    let gained = 0;
    while (pr.level < LEVEL_CAP && pr.xp >= xpNeeded(pr.level)) {
      pr.xp -= xpNeeded(pr.level);
      pr.level++; pr.skillPoints = (pr.skillPoints ?? 0) + 1;
      gained++;
      refresh(true);
      G.events.emit('player:levelup', { level: pr.level });
    }
    if (pr.level >= LEVEL_CAP) pr.xp = 0;
    if (gained > 0 && !o?.silent) {
      const pl = G.player;
      if (pl) { fxPos.x = pl.pos.x; fxPos.y = pl.pos.y + 0.2; fxPos.z = pl.pos.z; G.fx?.burst?.('levelup', fxPos, { count: 40 }); }
      G.audio?.playSfx?.('levelup');
      G.ui?.toast?.(`Stufe ${pr.level} erreicht! +1 Fertigkeitspunkt`, { icon: 'levelup' });
      for (const id of CLASSES[pr.classId]?.abilities ?? []) announceUnlock(id, pr.level, gained);
    }
    return gained;
  }

  function announceUnlock(abilityId, level, gained) {
    const ab = G.player?.abilityDefs?.find((a) => a.id === abilityId);
    if (ab && ab.unlockLevel > level - gained && ab.unlockLevel <= level) G.ui?.toast?.(`Neue Fähigkeit: ${ab.name}`, { icon: 'ability' });
  }

  /** Add gold (the hero's gold bonus applies to found gold). @returns {number} gold actually added */
  function addGold(n, bonus = true) {
    const pr = G.profile;
    if (!pr || !(n > 0)) return 0;
    const amount = Math.round(n * (bonus ? G.player?.derived?.goldMul ?? 1 : 1));
    pr.gold = (pr.gold ?? 0) + amount;
    return amount;
  }

  /** XP still missing for the next level (0 at the cap). */
  function xpToNext() {
    const pr = G.profile;
    return !pr || pr.level >= LEVEL_CAP ? 0 : xpNeeded(pr.level) - pr.xp;
  }

  /** Progress through the current level, 0..1 (1 at the cap). */
  function progress01() {
    const pr = G.profile;
    return !pr || pr.level >= LEVEL_CAP ? 1 : clamp(pr.xp / xpNeeded(pr.level), 0, 1);
  }

  /** Current rank of a skill. */
  function skillRank(id) { return G.profile?.skills?.[id] ?? 0; }

  /** Skill points already invested. */
  function spentPoints() {
    const sk = G.profile?.skills ?? {};
    let n = 0;
    for (const id in sk) n += sk[id];
    return n;
  }

  /** @returns {boolean} whether a point can be put into the skill right now */
  function canSpend(id) {
    const pr = G.profile;
    const node = pr && getSkill(pr.classId, id);
    if (!node || (pr.skillPoints ?? 0) < 1) return false;
    if (skillRank(id) >= node.maxRank) return false;
    if (node.minLevel && pr.level < node.minLevel) return false;
    if (node.requires && skillRank(node.requires) < 1) return false;
    return true;
  }

  /** Invest one skill point. @returns {boolean} success */
  function spendSkill(id) {
    if (!canSpend(id)) return false;
    const pr = G.profile;
    pr.skills ??= {};
    pr.skills[id] = skillRank(id) + 1;
    pr.skillPoints--;
    refresh(false);
    G.audio?.playSfx?.('ui_confirm');
    return true;
  }

  /** Refund every invested point (offered at camp). @returns {number} points refunded */
  function respec() {
    const pr = G.profile;
    if (!pr) return 0;
    const n = spentPoints();
    pr.skills = {};
    pr.skillPoints = (pr.skillPoints ?? 0) + n;
    refresh(false);
    return n;
  }

  /** XP a defeated enemy is worth for the current hero level. */
  function killXp(actor) {
    const t = XP_TUNING;
    const lvl = actor.level ?? G.chapter?.enemyLevel ?? 1;
    const base = actor.xp ?? actor.def?.xp ?? actor.type?.xp ?? t.defaultKillXp * (actor.isBoss ? t.bossMul : actor.elite ? t.eliteMul : 1);
    const diff = lvl - (G.profile?.level ?? 1);
    const rel = diff >= 0 ? Math.min(1.5, 1 + diff * 0.1) : Math.max(0.5, 1 + diff * 0.1);
    return base * t.killScale * (1 + t.perEnemyLevel * (lvl - 1)) * rel;
  }

  function onDied(e) {
    const a = e.actor;
    const pr = G.profile;
    if (!a || a.faction !== 'enemy' || !pr || a.noReward) return;
    addXp(killXp(a));
    const type = a.def ?? a.type ?? null;
    const loot = rollLoot(type ? { ...type, boss: a.isBoss, elite: a.elite } : { boss: a.isBoss, elite: a.elite }, G.chapter?.index ?? pr.chapterIndex ?? 0);
    if (loot.gold > 0) addGold(loot.gold);
    if (loot.potions > 0 && (pr.potions ?? 0) < MAX_POTIONS) {
      pr.potions = (pr.potions ?? 0) + loot.potions;
      G.ui?.toast?.('Heiltrank gefunden', { icon: 'potion' });
      G.audio?.playSfx?.('pickup');
    }
    if (loot.item) grantItem(loot.item);
    const heal = G.player?.mod?.('killHealPct') ?? 0;
    if (heal > 0 && G.player.alive) G.player.heal(G.player.hpMax * heal);
  }

  /** Stop listening to kills. */
  function dispose() { off(); }

  return {
    addXp, addGold, xpToNext, progress01, xpProgress: progress01, xpForLevel: xpNeeded, canSpend, spendSkill, respec, skillRank,
    spentPoints, killXp, dispose,
    // Inventory operations re-exported so UI code can reach them through G.progression.
    grantItem, equip, unequip, sellItem, buyItem, merchantStock,
  };
}
