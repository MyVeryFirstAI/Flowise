// Boots the real game on old, damaged and nonsensical saves and continues them.
//   node tools/dev-core-saves.mjs [--only <part of a case name>]
// Every case must reach the title, offer what the save allows, and play on without an error. Exit code 1 on a failure.
import { parseArgs, startServer, openBrowser } from './dev-core-lib.mjs';

const args = parseArgs();
const PROFILE = 'glutpfad.profile.v1.debug', SETTINGS = 'glutpfad.settings.v1.debug';
const wrap = (profile) => JSON.stringify({ v: 1, savedAt: Date.now(), profile });
const old = { version: 1, classId: 'elf', level: 4, chapterIndex: 2, checkpoint: { beat: 3 } };

/** name, stored profile text, chapter that must open (null = no game to continue), stored settings text */
const CASES = [
  ['text that is no JSON', '{"v":1,"profile":{"classId":"el', null],
  ['a number instead of a save', '42', null],
  ['a list instead of a save', '[1,2,3]', null],
  ['a profile without class', wrap({ level: 7 }), null],
  ['an unknown class', wrap({ classId: 'wizard', level: 7 }), null],
  ['damaged settings', null, null, '{"music":"loud","camSens":null,"quality":7,"lefty":'],
  ['settings with wrong types', wrap(old), 'ch03', JSON.stringify({ music: 'loud', sfx: -4, camSens: 900, quality: 'ultra' })],
  ['a save of version 1', wrap(old), 'ch03'],
  ['only a class', wrap({ classId: 'human' }), 'ch01'],
  ['nonsense in every field', wrap({ classId: 'dwarf', level: 'x', xp: null, skillPoints: -3, skills: [1, 2], equipment: 'axe', inventory: { a: 1 },
    potions: 1e99, gold: -50, chapterIndex: 'three', checkpoint: 'cp1', completed: 'all', parked: 5, flags: [], stats: null, difficulty: 9 }), 'ch01'],
  ['items and skills that do not exist', wrap({ classId: 'elf', level: 3, chapterIndex: 1, inventory: ['sword_of_nothing', 'weapon_elf_1'],
    equipment: { weapon: 'sword_of_nothing', armor: 'weapon_elf_1' }, skills: { flying: 3 }, checkpoint: null }), 'ch02'],
  ['a checkpoint beyond the end of the chapter', wrap({ ...old, checkpoint: { id: 'gone', beat: 900, flags: { x: 1 }, found: [3], granted: [{}] } }), 'ch03'],
  ['a chapter beyond the end of the story', wrap({ ...old, chapterIndex: 99, checkpoint: null }), 'any'],
  ['a finished game of version 1', wrap({ ...old, chapterIndex: 9, checkpoint: null, flags: { finished: true } }), null],
];

const server = await startServer();
const { page, errors, close } = await openBrowser({ viewport: { width: 640, height: 360 } });
let failures = 0;
const check = (ok, text) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const buttons = () => page.evaluate(() => [...document.querySelectorAll('.gp-title__menu .gp-button')].filter((b) => !b.hidden).map((b) => b.textContent));

await page.goto(`${server.base}styles.css`);
for (const [name, profile, chapter, settings] of CASES.filter((c) => !args.only || c[0].includes(args.only))) {
  console.log(name);
  errors.length = 0;
  try {
    // the running game saves when its page goes away: store the case from a page without the game
    await page.goto(`${server.base}styles.css`);
    await page.evaluate(([keys, values]) => { localStorage.clear(); keys.forEach((k, i) => { if (values[i]) localStorage.setItem(k, values[i]); }); },
      [[PROFILE, SETTINGS], [profile, settings]]);
    await page.goto(`${server.base}index.html?debug=1&mute=1&quality=low`);
    await page.waitForFunction(() => window.__glut, null, { timeout: 60000 });
    await page.evaluate(() => window.__glut.ready.then(() => true));
    await page.waitForFunction(() => document.querySelector('.gp-title__menu'), null, { timeout: 30000 });
    const offered = await buttons();
    check(offered.includes('Fortsetzen') === !!chapter, `title offers ${offered.join(', ')}`);
    if (chapter) {
      await page.locator('.gp-title__menu .gp-button', { hasText: 'Fortsetzen' }).click();
      await page.waitForFunction(() => ['playing', 'cutscene', 'dialogue'].includes(window.__glut.G.state) && !window.__glut.G.game.loading, null, { timeout: 90000 });
      const st = await page.evaluate(() => { window.__glut.god(true); return window.__glut.step(1 / 30, 150); });
      const sane = await page.evaluate(() => {
        const { profile: p, player } = window.__glut.G;
        return [p.level, p.xp, p.gold, p.potions, p.skillPoints, player.hp, player.hpMax, p.stats.playTime].every((v) => Number.isFinite(v) && v >= 0) 
          && p.inventory.some((id) => id.startsWith('weapon_')) && Object.values(p.equipment).every((id) => id === null || p.inventory.includes(id));
      });
      check((chapter === 'any' || st.chapter === chapter) && st.player?.alive && sane, `continues in ${st.chapter}, beat ${st.beat} (${st.beatType}), level ${st.player?.level}, ${st.player?.hp} hp`);
    }
  } catch (err) { check(false, err.message.split('\n')[0]); }
  check(!errors.length, `no console errors${errors.length ? `: ${[...new Set(errors)].join(' | ')}` : ''}`);
}
await close();
server.stop();
console.log(failures ? `\n${failures} FAILURE(S)` : '\nall saves load');
process.exit(failures ? 1 : 0);
