// Drives dev/combat.html in headless Chromium: unit checks, a 60 s simulated scenario per class, screenshots.
// Usage: node tools/serve.mjs 8105 &   then   node tools/dev-combat.mjs [--shots] [--port 8105]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// playwright is installed globally and resolved through NODE_PATH, which only CommonJS honours
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const port = args.includes('--port') ? Number(args[args.indexOf('--port') + 1]) : 8105;
const shots = args.includes('--shots');
const outDir = path.join(root, 'dev', 'out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}\n${e.stack ?? ''}`));

await page.goto(`http://localhost:${port}/dev/combat.html`);
await page.waitForFunction(() => window.__ctReady === true, null, { timeout: 30000 });

let failed = 0, total = 0;
function report(title, res) {
  console.log(`\n=== ${title} ===`);
  for (const c of res.checks) {
    total++;
    if (!c.ok) { failed++; console.log(`  FAIL  ${c.name}  ${c.detail ? `(${c.detail})` : ''}`); }
  }
  console.log(`  ${res.checks.filter((c) => c.ok).length}/${res.checks.length} checks passed`);
  if (res.errors?.length) { failed += res.errors.length; console.log('  page errors:', res.errors); }
}

try {
  const unit = await page.evaluate(() => window.__ct.unit());
  report('unit', unit);
  for (const cls of ['elf', 'dwarf', 'human']) {
    const t = Date.now();
    const res = await page.evaluate((c) => window.__ct.scenario(c), cls);
    report(`scenario ${cls} (${res.simTime} s simulated, ${Date.now() - t} ms)`, res);
    console.log('  stat:', JSON.stringify(res.stat));
    console.log('  level', res.level, 'gold', res.gold, 'inventory', res.inventory.join(','));
    console.log('  fx:', JSON.stringify(res.log.fx));
    console.log('  sfx:', JSON.stringify(res.log.sfx));
    console.log('  toasts:', JSON.stringify(res.log.toasts));
  }
  if (shots) {
    const poses = [['elf', 'projectiles'], ['elf', 'ability1'], ['elf', 'ability2'], ['elf', 'heavy'], ['dwarf', 'ability2'], ['dwarf', 'ability3'], ['dwarf', 'heavy'],
      ['human', 'ability2'], ['human', 'ability3'], ['human', 'fight']];
    for (const [cls, pose] of poses) {
      await page.evaluate(([c, p]) => window.__ct.show(c, p), [cls, pose]);
      await page.screenshot({ path: path.join(outDir, `combat-${cls}-${pose}.png`) });
    }
    console.log(`\nscreenshots written to ${outDir}`);
  }
} catch (err) {
  failed++;
  console.log('driver error:', err.message);
}

if (problems.length) { failed += problems.length; console.log('\nconsole problems:\n' + problems.join('\n')); }
console.log(`\n${failed === 0 ? 'ALL GOOD' : `${failed} PROBLEM(S)`} — ${total} checks`);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
