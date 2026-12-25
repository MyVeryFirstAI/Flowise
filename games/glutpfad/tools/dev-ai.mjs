// Drives dev/ai.html in headless Chromium: registry checks, a duel per enemy type (balance table), pack behaviour,
// every boss fight, Milo, NPCs and optional screenshots.
// Usage: node tools/serve.mjs 8111 &   then   node tools/dev-ai.mjs [--port 8111] [--only unit,duel,group,boss,mechanics,milo,npc]
//        [--type wicht,schrat] [--boss vhar,varga] [--cls human|dwarf|elf] [--story] [--shots]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// playwright is installed globally and resolved through NODE_PATH, which only CommonJS honours
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const port = Number(opt('port', 8111));
const only = opt('only', 'unit,duel,group,boss,mechanics,milo,npc').split(',');
const cls = opt('cls', 'human');
const level = Number(opt('level', 6));
const skill = Number(opt('skill', 0.6));       // share of wind-ups the duel bot reacts to (1 = flawless player)
const shots = args.includes('--shots');
const outDir = path.join(root, 'dev', 'out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 880, height: 495 } });
const problems = [];
// SwiftShader reports a harmless driver note whenever a screenshot reads the canvas back; everything else counts.
const DRIVER_NOISE = /GPU stall due to ReadPixels/;
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !DRIVER_NOISE.test(m.text())) problems.push(`[console.${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}\n${e.stack ?? ''}`));

await page.goto(`http://localhost:${port}/dev/ai.html`);
await page.waitForFunction(() => window.__aiReady === true, null, { timeout: 30000 });
const ids = await page.evaluate(() => ({ enemies: window.__ai.ENEMY_IDS, bosses: window.__ai.BOSS_IDS }));

let failed = 0, total = 0;
function report(title, res) {
  const bad = res.checks.filter((c) => !c.ok);
  total += res.checks.length; failed += bad.length;
  console.log(`${bad.length || res.errors?.length ? 'FAIL' : 'ok  '}  ${title}  (${res.checks.length - bad.length}/${res.checks.length})`);
  for (const c of bad) console.log(`        ✗ ${c.name}${c.detail ? `  [${c.detail}]` : ''}`);
  if (res.errors?.length) { failed += res.errors.length; console.log('        page errors:', res.errors); }
  for (const key of ['sfx', 'fx']) if (res[key]?.length) { failed++; console.log(`        unknown ${key} names: ${res[key].join(', ')}`); }
}
function table(rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const width = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? '-').length)));
  const line = (cells) => cells.map((c, i) => String(c ?? '-').padEnd(width[i])).join('  ');
  console.log(`  ${line(cols)}`);
  for (const r of rows) console.log(`  ${line(cols.map((c) => r[c]))}`);
}
const timed = async (fn) => { const t = Date.now(); const res = await fn(); return [res, Date.now() - t]; };

try {
  if (only.includes('unit')) report('unit', await page.evaluate(() => window.__ai.unit()));

  if (only.includes('duel')) {
    const rows = [];
    const types = opt('type', ids.enemies.join(',')).split(',');
    console.log(`\n=== duels: one enemy against a level-${level} ${cls} (auto-fighting, dodge skill ${skill}) and Milo ===`);
    for (const type of types) {
      const [res] = await timed(() => page.evaluate(([t, c, l, s]) => window.__ai.duel(t, { cls: c, level: l, skill: s }), [type, cls, level, skill]));
      report(`duel ${type}`, res);
      rows.push(res.row);
    }
    console.log('\n  time to kill (s) and damage taken per enemy type at equal level:');
    table(rows.map(({ patterns, ...r }) => r));
    const elite = await page.evaluate(([c, l]) => window.__ai.duel('raeuber', { cls: c, level: l, elite: true }), [cls, level]);
    report('duel raeuber (elite)', elite);
    const trio = await page.evaluate(([c, l]) => window.__ai.duel('wicht', { cls: c, level: l, count: 3 }), [cls, level]);
    report('duel 3 × wicht', trio);
    table([elite.row, trio.row].map(({ patterns, ...r }) => r));
  }

  if (only.includes('group')) report('group', await page.evaluate(() => window.__ai.group()));

  if (only.includes('boss')) {
    const rows = [];
    const list = opt('boss', ids.bosses.join(',')).split(',');
    console.log(`\n=== boss fights (${cls} at the level and with the gear of the chapter, no skills, refilled when low) ===`);
    for (const id of list) {
      const [res, ms] = await timed(() => page.evaluate(([b, c, s, l]) => window.__ai.boss(b, { cls: c, story: s, level: l, maxTime: 900 }), [id, cls, args.includes('--story'), undefined]));
      report(`boss ${id}  (${ms} ms)`, res);
      console.log(`        patterns: ${Object.entries(res.patterns).map(([k, v]) => `${k}×${v}`).join(' ')}`);
      if (res.barks.length) console.log(`        lines: ${res.barks.slice(0, 6).join(' | ')}`);
      if (res.fails.length) console.log(`        chapter fails: ${res.fails.join(',')}`);
      rows.push(res.row);
    }
    console.log('');
    table(rows);
  }

  if (only.includes('mechanics')) report('boss mechanics', await page.evaluate(() => window.__ai.mechanics()));
  if (only.includes('milo')) report('milo', await page.evaluate(() => window.__ai.milo()));
  if (only.includes('npc')) report('npc', await page.evaluate(() => window.__ai.npc()));

  if (shots) {
    const poses = [
      ['enemy', 'wicht', { t: 4, count: 5 }], ['enemy', 'schrat', { until: 'asthieb', at: 0.6, t: 12, count: 1 }],
      ['enemy', 'harpyie', { t: 5, count: 3 }], ['enemy', 'aschenritter', { t: 5, count: 2, elite: true }],
      ['boss', 'haeuptling', { until: 'knochenbrecher', at: 0.8, t: 30 }],
      ['boss', 'grauzahn', { until: 'sprung', at: 0.5, t: 30 }],
      ['boss', 'moormutter', { until: 'wurzelpeitsche', at: 0.8, t: 40, safe: true }],
      ['boss', 'moormutter', { phase: 1, until: 'sog', at: 2.0, t: 60, safe: true, name: 'moormutter-sog' }],
      ['boss', 'varga', { phase: 1, until: 'klingentanz', at: 0.5, t: 60, safe: true }],
      ['boss', 'schlackenwaechter', { until: 'ueberhitzt', at: 1.5, t: 90, safe: true }],
      ['boss', 'schlackenwaechter', { phase: 1, until: 'schmiedebeben', at: 2.2, t: 90, safe: true, name: 'schlackenwaechter-beben' }],
      ['boss', 'kreischwind', { until: 'sturzflug', at: 0.7, t: 40, safe: true }],
      ['boss', 'kreischwind', { phase: 1, until: 'federregen', at: 0.9, t: 90, extra: 1.6, safe: true, name: 'kreischwind-federregen' }],
      ['boss', 'aschenvogt', { phase: 1, until: 'aschesturm', at: 2.4, t: 90, safe: true }],
      ['boss', 'nachtweberin', { phase: 1, until: 'doppelfaden', at: 2.2, t: 90, safe: true }],
      ['boss', 'nachtweberin', { until: 'fadenfessel', at: 3, t: 60, safe: true, name: 'nachtweberin-fessel' }],
      ['boss', 'frostkoloss', { phase: 2, until: 'eisstern', at: 1.1, t: 120, safe: true }],
      ['boss', 'frostkoloss', { until: 'eisfaust', at: 1.3, t: 60, extra: 0.4, safe: true, name: 'frostkoloss-faust' }],
      ['boss', 'vhar', { until: 'klingenfolge', at: 0.5, t: 40, safe: true }],
      ['boss', 'vhar', { phase: 1, until: 'daemmerstrahl', at: 2.4, t: 120, safe: true, name: 'vhar-strahl' }],
      ['boss', 'vhar', { phase: 1, until: 'daemmerspirale', at: 3, t: 120, safe: true, name: 'vhar-spirale' }],
      ['boss', 'vhar', { phase: 2, until: 'daemmerkreuz', at: 2.4, t: 160, safe: true, name: 'vhar-kreuz' }],
    ];
    const pick = opt('shot', '');
    for (const [kind, id, o] of poses) {
      const name = o.name ?? id;
      if (pick && !name.includes(pick)) continue;
      const info = await page.evaluate(([k, i, v]) => window.__ai.show(k, i, v), [kind, id, o]);
      if (info.errors.length) { failed += info.errors.length; console.log('  page errors:', info.errors); }
      console.log(`  shot ${name}: ${JSON.stringify(info)}`);
      await page.screenshot({ path: path.join(outDir, `ai-${name}.png`) });
    }
    console.log(`\nscreenshots written to ${outDir}`);
  }
} catch (err) {
  failed++;
  console.log('driver error:', err.message);
}

if (problems.length) { failed += problems.length; console.log('\nconsole problems:\n' + [...new Set(problems)].slice(0, 30).join('\n')); }
console.log(`\n${failed === 0 ? 'ALL GOOD' : `${failed} PROBLEM(S)`} — ${total} checks`);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
