// One continuous journey through the real user interface on a touch phone: title → class select → all ten chapters with
// their summaries and camps → credits → title. The autopilot plays (no god mode); menus are tapped like a player would:
// talents learned, better gear and potions bought and worn. The save is carried along; in one chapter the page is reloaded
// at a checkpoint and the journey continued from the title screen.
//   node tools/playthrough.mjs [--class elf] [--choice 0] [--secrets all|none|half] [--seed 1] [--reload ch05]
//                              [--difficulty normal] [--desktop | --viewport 390x844] [--shots] [--json dev/out/journey.json]
// --viewport 390x844 plays on a phone held upright, where the game turns its picture. Also fails when the page asks for a
// file outside index.html, styles.css, vendor/ and src/ or for anything from another host.
// Prints level, gear, gold and loss per chapter. Exit code 1 when anything gets stuck, an error is reported or state is lost.
import fs from 'node:fs';
import { parseArgs, startServer, openBrowser, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const mobile = !args.desktop, classId = args.class ?? 'elf', reloadIn = args.reload ?? 'ch05';
const server = await startServer();
const [vw, vh] = String(args.viewport ?? '').split('x').map(Number);
const session = await openBrowser({ mobile, viewport: vw && vh ? { width: vw, height: vh } : undefined });
const { page, errors } = session;
const problems = [], rows = [], asked = new Set();
page.on('request', (q) => { if (!/^(data|blob):/.test(q.url())) asked.add(q.url().split('?')[0]); });
const fail = (text) => { console.log(`  FAIL ${text}`); problems.push(text); };
const glut = (fn, arg) => page.evaluate(fn, arg);
const press = async (selector, hasText) => {
  const target = page.locator(selector, hasText ? { hasText } : undefined).first();
  await target.waitFor({ state: 'visible', timeout: 20000 });
  if (mobile) await target.tap(); else await target.click();
};
const visible = (selector) => glut((s) => [...document.querySelectorAll(s)].some((e) => !e.hidden && !e.disabled && e.offsetParent !== null), selector);
const LIVE = ['playing', 'cutscene', 'dialogue'];
const waitState = (list, timeout = 90000) => page.waitForFunction((l) => l.includes(window.__glut.G.state) && !window.__glut.G.game.loading, list, { timeout });
const profile = () => glut(() => JSON.parse(JSON.stringify(window.__glut.G.profile)));
const shot = async (name) => { if (args.shots) { await glut(() => window.__glut.render()); await page.screenshot({ path: outPath(`dev/out/journey-${classId}-${name}.png`) }); } };

async function boot() {
  await page.goto(`${server.base}index.html?debug=1&mute=1&quality=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__glut, null, { timeout: 60000 });
  await glut(() => window.__glut.ready.then(() => true));
  if (args.seed !== undefined) {
    await glut((n) => { let s = n >>> 0 || 1; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, Number(args.seed));
  }
  await page.waitForTimeout(900);
}

/** Let the bot play from here to the end of the chapter; `stop(state)` may end it earlier. */
async function play(index, stop) {
  const secrets = args.secrets === 'all' || (args.secrets !== 'none' && index % 2 === 1);
  const engage = () => glut((o) => window.__glut.autopilot(true, o), { menus: false, choice: Number(args.choice ?? 0), secrets });
  await engage();
  let deaths = 0;
  for (let i = 0; i < 900; i++) {
    const st = await glut(() => window.__glut.step(1 / 30, 90));
    if (st.state === 'chapterEnd') return { end: true, deaths };
    if (st.state === 'dead') {
      deaths++;
      if (deaths > 8) { fail(`ch${index + 1}: too many deaths`); return { end: false, deaths }; }
      await glut(() => window.__glut.run());
      await page.waitForSelector('.gp-over .gp-button--primary', { timeout: 15000 });
      await page.waitForTimeout(700);
      await press('.gp-over .gp-button--primary');
      await waitState(LIVE);
      await engage();
      continue;
    }
    if (st.stuck) { fail(`ch${index + 1}: stuck at (${st.stuck.at.x}, ${st.stuck.at.z}) ${st.stuck.reason} ${st.stuck.beat}`); return { end: false, deaths }; }
    if (stop?.(st)) return { end: false, deaths, stopped: true };
  }
  fail(`ch${index + 1}: endless`);
  return { end: false, deaths };
}

/** The camp between two chapters: learn talents, buy the best affordable gear of this class, fill up potions, put it on. */
async function camp() {
  await page.waitForSelector('.gp-camp', { timeout: 15000 });
  await page.waitForTimeout(300);
  await press('.gp-tab', 'Fähigkeiten');
  for (let i = 0; i < 8 && await visible('.gp-tree .gp-node.is-open'); i++) {
    await press('.gp-tree .gp-node.is-open');
    if (!await visible('.gp-detail__action .gp-button--primary')) break;
    await press('.gp-detail__action .gp-button--primary');
  }
  await press('.gp-tab', 'Händler');
  const bought = [];
  for (let i = 0; i < 8; i++) {
    const want = await glut(async () => {
      const { ITEMS } = await import('./src/combat/items.js'), { G } = window.__glut, p = G.profile;
      const tierOf = (id) => ITEMS[id]?.tier ?? 0, best = { weapon: tierOf(p.equipment.weapon), armor: tierOf(p.equipment.armor) };
      for (const id of p.inventory) { const it = ITEMS[id]; if (it && best[it.slot] !== undefined) best[it.slot] = Math.max(best[it.slot], it.tier); }
      const offer = [...document.querySelectorAll('.gp-item--shop:not(.is-owned):not(.is-poor)')].map((b) => b.querySelector('.gp-node__name').textContent);
      if (p.potions < 3 && offer.includes('Heiltrank')) return 'Heiltrank';
      const good = Object.values(ITEMS).filter((it) => offer.includes(it.name) && (best[it.slot] !== undefined ? it.tier > best[it.slot] : !p.equipment[it.slot]));
      return good.sort((a, b) => (a.slot === 'weapon' ? -1 : 1) - (b.slot === 'weapon' ? -1 : 1) || b.tier - a.tier)[0]?.name ?? null;
    });
    if (!want) break;
    await press('.gp-item--shop', want);
    await press('.gp-detail__action .gp-button--primary');
    bought.push(want);
  }
  await press('.gp-tab', 'Ausrüstung');
  for (const slot of ['weapon', 'armor', 'trinket']) {
    const name = await glut(async (kind) => {
      const { ITEMS } = await import('./src/combat/items.js'), p = window.__glut.G.profile;
      const now = ITEMS[p.equipment[kind]]?.tier ?? 0;
      const best = p.inventory.map((id) => ITEMS[id]).filter((it) => it?.slot === kind && it.id !== p.equipment[kind]).sort((a, b) => b.tier - a.tier)[0];
      return best && best.tier > now ? best.name : null;
    }, slot);
    if (!name) continue;
    await press('.gp-item', name);
    await press('.gp-detail__action .gp-button--primary');
  }
  return bought;
}

/** What must survive a reload. */
// Optional scenes met since the checkpoint (flags _t:…) are open again after a reload, as intended.
const lasting = (flags) => Object.fromEntries(Object.entries(flags).filter(([key]) => !key.startsWith('_t:')));
const essence = (p) => JSON.stringify([p.classId, p.level, p.xp, p.gold, p.potions, p.skills, p.equipment, p.inventory, lasting(p.flags), p.completed, p.chapterIndex, p.checkpoint?.id]);

try {
  console.log(`journey of the ${classId} (${mobile ? `touch phone ${vw && vh ? `${vw}x${vh}` : '844x390'}` : 'desktop'}, choice ${args.choice ?? 0})`);
  await boot();
  await press('.gp-title__menu .gp-button:not([hidden])');
  await page.waitForSelector('.gp-select__cards');
  await page.waitForTimeout(600);
  const card = page.locator('.gp-select__cards > *').nth(Math.max(0, ['elf', 'dwarf', 'human'].indexOf(classId)));
  if (mobile) await card.tap(); else await card.click();
  await press('.gp-select__foot .gp-button--primary');
  await press('.gp-sheet--first .gp-button--primary');
  await waitState(LIVE);
  if (args.difficulty) await glut((d) => { window.__glut.G.settings.difficulty = d; }, args.difficulty);
  for (let index = 0; index < 10; index++) {
    const id = `ch${String(index + 1).padStart(2, '0')}`;
    const at = await glut(() => ({ chapter: window.__glut.G.chapter.id, time: window.__glut.G.time, m: window.__glut.report().metrics }));
    if (at.chapter !== id) { fail(`expected ${id}, the game is in ${at.chapter}`); break; }
    const p0 = await profile();
    let run, extraTime = 0, extra = null, deaths = 0;
    if (id === reloadIn) {
      let seen = 0;
      run = await play(index, (st) => (seen = st.beat) > 40 && st.state === 'playing');
      deaths += run.deaths;
      if (run.stopped) {
        const saved = await glut(() => JSON.parse(JSON.stringify(window.__glut.G.save.loadProfile?.() ?? null)));
        const r = await glut(() => ({ time: window.__glut.G.time, m: window.__glut.report().metrics }));
        extraTime = r.time - at.time; extra = Object.fromEntries(Object.entries(r.m).map(([key, v]) => [key, v - at.m[key]]));
        await boot();
        await press('.gp-title__menu .gp-button', 'Fortsetzen');
        await waitState(LIVE);
        const now = await profile(), st = await glut(() => window.__glut.state());
        if (saved && essence(now) !== essence(saved)) fail(`state lost by the reload:\n    ${essence(saved)}\n    ${essence(now)}`);
        if (st.chapter !== id || !now.checkpoint) fail(`continue led to ${st.chapter}, checkpoint ${now.checkpoint?.id}`);
        console.log(`  reload in ${id} at beat ${seen}: continues at checkpoint "${now.checkpoint?.id}", beat ${st.beat}, level ${now.level}, ${now.gold} gold${saved ? ', profile identical' : ''}`);
        at.time = 0; at.m = { damage: 0, potions: 0, miloDamage: 0, miloDowns: 0, kills: 0 };
        run = await play(index);
      }
    } else run = await play(index);
    deaths += run.deaths;
    if (!run.end) break;
    const end = await glut(() => ({ time: window.__glut.G.time, r: window.__glut.report() }));
    const d = (key) => end.r.metrics[key] - at.m[key] + (extra?.[key] ?? 0);
    const s = end.r.complete?.stats;
    await glut(() => window.__glut.run());
    await page.waitForSelector('.gp-done', { timeout: 15000 });
    await page.waitForTimeout(700);
    await shot(`${id}-done`);
    const p1 = await profile();
    const row = { id, minutes: (end.time - at.time + extraTime) / 60, level: p0.level, levelEnd: p1.level, weapon: p0.equipment.weapon, armor: p0.equipment.armor, trinket: p0.equipment.trinket,
      points: p0.skillPoints, gold: p0.gold, goldEnd: p1.gold, xp: s?.xp, secrets: `${s?.secrets}/${s?.secretsTotal}`, deaths, lost: d('damage'), potions: d('potions'), milo: d('miloDamage'), downs: d('miloDowns') };
    rows.push(row);
    await press('.gp-done .gp-button--primary');
    if (index < 9) {
      row.bought = await camp();
      await shot(`${id}-camp`);
      await press('.gp-camp__rail .gp-button--primary', 'Weiterreisen');
      await page.waitForFunction((n) => window.__glut.G.profile.chapterIndex === n && !window.__glut.G.game.loading && window.__glut.G.level, index + 1, { timeout: 90000 });
      await waitState(LIVE);
    }
    console.log(`  ok   ${id} ${row.minutes.toFixed(1).padStart(5)} min  level ${row.level}→${row.levelEnd}  ${row.weapon}, ${row.armor}, ${row.trinket ?? '–'}  gold ${row.gold}→${row.goldEnd}  xp ${row.xp}  secrets ${row.secrets}`
      + `  deaths ${row.deaths}  lost ${Math.round(row.lost * 100)}%  potions ${row.potions}  Milo ${Math.round(row.milo * 100)}% down ${row.downs}  bought ${(row.bought ?? []).join(', ') || '–'}`);
    if (row.deaths > 1) fail(`${id}: ${row.deaths} deaths`);
    if (errors.length) { fail(`errors: ${[...new Set(errors)].slice(0, 3).join(' | ')}`); break; }
  }
  if (rows.length === 10) {
    await page.waitForSelector('.gp-credits', { timeout: 15000 });
    await page.waitForTimeout(1200);
    await shot('credits');
    await press('.gp-credits__skip');
    await waitState(['title'], 30000);
    const p = await profile();
    if (p && (p.completed?.length ?? 0) < 10) fail(`only ${p.completed?.length} chapters count as finished`);
    console.log(`  ok   credits → title, ${p?.completed?.length} chapters finished`);
  } else fail(`the journey ended after ${rows.length} chapters`);
  if (errors.length) fail(`console: ${[...new Set(errors)].slice(0, 3).join(' | ')}`);
} catch (err) {
  fail(`aborted: ${err.message.split('\n').slice(0, 4).join(' ')}`);
  await page.screenshot({ path: outPath('dev/out/journey-abort.png') }).catch(() => {});
} finally {
  await session.close();
  server.stop();
}
const outside = [...asked].filter((url) => !url.startsWith(server.base) || !/^(index\.html|styles\.css|(vendor|src)\/.+|favicon\.ico)?$/.test(url.slice(server.base.length)));
if (outside.length) fail(`asked for ${outside.slice(0, 5).join(', ')}`);
console.log(`  ${asked.size} files loaded, all of them index.html, styles.css, vendor/ or src/: ${outside.length ? 'no' : 'yes'}`);
console.log(`  total ${rows.reduce((s, r) => s + r.minutes, 0).toFixed(1)} simulated minutes without reading time, ${rows.reduce((s, r) => s + r.deaths, 0)} deaths`);
if (typeof args.json === 'string') fs.writeFileSync(outPath(args.json), JSON.stringify(rows));
console.log(problems.length ? `\n${problems.length} problem(s)` : '\njourney completed');
process.exit(problems.length ? 1 : 0);
