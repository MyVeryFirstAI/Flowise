// Rules around rewards, gear, choices and the way between chapters that were broken once. Drives the real game in the
// browser: node tools/dev-rules.mjs
import { startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const srv = await startServer(), s = await openBrowser({ viewport: { width: 640, height: 360 } });
s.page.setDefaultTimeout(0);
let passed = 0, failed = 0;
const check = (ok, text) => { if (ok) passed++; else failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); };

/** Run `fn` in the page; it returns [[ok, text], …]. */
async function group(name, fn) {
  console.log(name);
  let timer;
  try {
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer within 150 s')), 150000); });
    for (const [ok, text] of await Promise.race([s.page.evaluate(fn), late])) check(ok, text);
  } catch (err) { check(false, `${name}: ${err.message.split('\n')[0]}`); } finally { clearTimeout(timer); }
}

try {
  await openGame(s.page, srv.base, { quality: 'low' });
  await s.page.evaluate(() => {
    const T = window.__t = { wait: (ms) => new Promise((r) => setTimeout(r, ms)) };
    T.until = async (test, ms = 30000) => { const end = performance.now() + ms; while (!test() && performance.now() < end) await T.wait(50); return !!test(); };
    T.press = (selector, text) => { const b = [...document.querySelectorAll(selector)].find((x) => text.test(x.textContent)); b?.click(); return !!b; };
    T.toasts = async (fn) => { const G = window.__glut.G, list = [], old = G.ui.toast; G.ui.toast = (x) => { list.push(x); }; try { await fn(); } finally { G.ui.toast = old; } return list.join(' | '); };
  });

  await group('gear', async () => {
    const g = window.__glut, G = g.G, out = [];
    await g.start('dwarf', 8, { quality: 'low', seed: 1 }); await g.settle();
    const p = G.player, armor = G.profile.equipment.armor, max = p.hpMax;
    p.hp = 20; p.stamina = 10;
    const swap = () => { for (let i = 0; i < 15; i++) { G.profile.equipment.armor = i % 2 ? armor : null; p.applyStats(); } G.profile.equipment.armor = armor; p.applyStats(); };
    swap();
    out.push([!!armor && Math.abs(p.hp - 20) < 0.5 && p.hpMax === max && p.stamina < 11, `putting armour off and on 15 times does not heal (${p.hp.toFixed(1)} of ${p.hpMax}, stamina ${p.stamina.toFixed(1)})`]);
    p.hp = p.hpMax; swap();
    out.push([p.hp === p.hpMax, 'full life stays full']);
    const deals = { elf: ['phys', 'nature'], dwarf: ['phys', 'light'], human: ['phys', 'fire', 'light'] }, bad = [];
    for (const it of Object.values(G.items)) {
      const kinds = Object.keys(it.mods ?? {}).filter((k) => /^(fire|nature|light)DmgPct$/.test(k)).map((k) => k.slice(0, -6));
      const classes = it.classId ? [it.classId] : Array.isArray(it.classes) ? it.classes : it.cls ? [it.cls] : Object.keys(deals);
      for (const k of kinds) if (!classes.every((c) => (deals[c] ?? []).includes(k))) bad.push(`${it.id}:${k}`);
    }
    out.push([bad.length === 0, `no item raises a kind of damage its wearer cannot deal ${bad.join(' ')}`]);
    return out;
  });

  await group('rewards', async () => {
    const g = window.__glut, G = g.G, T = window.__t, out = [];
    await g.start('human', 0, { quality: 'low', seed: 1, god: true }); await g.settle();
    G.profile.potions = 5;
    const id = Object.values(G.items).find((i) => i.slot === 'trinket').id;
    if (!G.profile.inventory.includes(id)) G.profile.inventory.push(id);
    const gold = G.profile.gold, r = G.game.grant({ item: id, potions: 2 });
    out.push([r.potions === 0 && r.duplicateGold > 0 && G.profile.gold === gold + r.duplicateGold, `grant() tells what was really given: ${r.potions} potions, ${r.duplicateGold} gold for a duplicate`]);
    G.profile.potions = 4;
    out.push([G.game.grant({ potions: 2 }).potions === 1, 'one potion fits, one is reported']);
    const chest = G.level.getObject('huegeltruhe'), had = G.profile.gold;
    chest.onInteract(G.player);
    out.push([G.profile.gold > had, 'a chest pays']);
    g.run(); G.game.pause(); await T.wait(100);
    T.press('.gp-pause__menu button', /Zum Titel/); await T.wait(300); T.press('.gp-modal button', /Zum Titel/);
    await T.until(() => document.querySelector('.gp-title__menu'));
    await T.wait(400);
    T.press('.gp-title__menu button', /Fortsetzen/);
    await T.until(() => G.chapter && !G.game.loading && ['playing', 'cutscene', 'dialogue'].includes(G.state));
    out.push([G.level.getObject('huegeltruhe').state.open === true, 'it stays open after "Zum Titel" and "Fortsetzen"']);
    return out;
  });

  await group('fights', async () => {
    const g = window.__glut, G = g.G, out = [];
    await g.start('human', 7, { quality: 'low', seed: 1, checkpoint: 'cp3' });
    const cur = () => G.script.main?.cur;
    for (let i = 0; i < 200 && !(cur()?.type === 'boss' && cur().phase === 'fight'); i++) {
      if (G.state === 'dialogue') { if (!G.script.skip()) G.ui.skipDialogue(); }
      await g.step(1 / 30, 5);
    }
    const boss = cur()?.actor;
    if (!boss) return [[false, `boss fight not reached (${cur()?.type})`]];
    await g.step(1 / 30, 60);
    const m = G.halfling;
    m.iframes = 0; m.invulnerable = false; m.hp = 1; m._goDown(); m.downedTimer = 7;
    boss.deathless = false; boss.die(G.player);
    let failing = false;
    for (let i = 0; i < 400; i++) { await g.step(1 / 30, 2); if (G.game.failing || G.state === 'dead') { failing = true; break; } }
    out.push([!failing && !m.downed, 'Milo gets up when the boss falls and is not lost during the scene that follows']);
    // foes that dissolve
    const kills = G.game.run.kills, xp = G.game.run.xp, ember = m.ember, { dissolve } = await import('/src/story/beats/helpers.js');
    const foe = G.game.spawnEnemy('wicht', G.player.pos.x + 4, G.player.pos.z);
    dissolve(foe);
    await g.step(1 / 30, 5);
    out.push([!foe.alive && G.game.run.kills === kills && G.game.run.xp === xp && m.ember - ember < 1, `a foe that dissolves is no kill and pays nothing (alive ${foe.alive}, kills +${G.game.run.kills - kills}, xp +${G.game.run.xp - xp}, ember +${(m.ember - ember).toFixed(1)})`]);
    return out;
  });

  await group('between chapters', async () => {
    const g = window.__glut, G = g.G, T = window.__t, out = [];
    await g.start('human', 7, { quality: 'low', seed: 1, checkpoint: 'cp1', god: true });
    G.profile.completed = [0, 1, 2, 3, 4, 5, 6];
    const before = JSON.stringify(G.profile.checkpoint.found ?? []);
    g.run();
    await G.game.playChapter(6);
    G.level.getObject('truhe1').onInteract(G.player);
    G.game.completeChapter(); await T.wait(500);
    window.dispatchEvent(new Event('blur'));
    out.push([G.profile.chapterIndex === 7 && JSON.stringify(G.profile.checkpoint?.found ?? []) === before, 'chests of a repeated chapter are not noted in the checkpoint of the story']);

    // a different decision in a repetition
    const forward = async (id) => T.until(() => { if (G.chapter?.id === id && !G.game.loading) return true; [...document.querySelectorAll('.gp-layer--menu .gp-button--primary:not([disabled])')].at(-1)?.click(); return false; }, 60000);
    await g.start('human', 4, { quality: 'low', seed: 1, flags: { vargaSpared: true }, god: true });
    g.run();
    G.profile.completed = [0, 1, 2, 3];
    await G.game.playChapter(3);
    G.flags.vargaSpared = false;
    G.game.completeChapter(); await T.wait(300);
    await forward('ch05');
    out.push([G.flags.vargaSpared === false, 'a decision made differently in a repeated chapter reaches the parked journey']);

    // closing the page at the camp
    await g.start('human', 0, { quality: 'low', seed: 1, god: true });
    g.run();
    G.game.completeChapter(); await T.wait(500);
    out.push([G.profile.atCamp === true && G.profile.chapterIndex === 1, 'the profile remembers that the camp is still ahead']);
    await G.game.showBackdrop();
    G.ui.hideAll?.();
    G.game.runFlow(G.game.continueGame());
    out.push([await T.until(() => document.querySelector('.gp-camp'), 8000) && G.chapter === null, '"Fortsetzen" opens the camp first']);
    await forward('ch02');
    out.push([G.profile.atCamp === false && G.chapter?.id === 'ch02', 'from there the journey goes on']);
    return out;
  });
  check(s.errors.length === 0, `no errors in the console ${s.errors.slice(0, 3).join(' | ')}`);
} finally { await s.close(); srv.stop(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
