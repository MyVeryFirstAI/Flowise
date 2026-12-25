// Drives dev/story.html in headless Chromium:  node tools/dev-story-page.mjs [port]
// Expects `node tools/serve.mjs <port>` to be running. Fails on test failures, console errors and page errors.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright is a globally installed dev tool: resolve it through require (honours NODE_PATH), not the project.
const { chromium } = createRequire(import.meta.url)('playwright');

const port = Number(process.argv[2] || 8112);
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dev/out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (msg) => { if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console.${msg.type()}: ${msg.text()}`); });
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
page.on('requestfailed', (req) => problems.push(`request failed: ${req.url()}`));

let state = null;
try {
  await page.goto(`http://localhost:${port}/dev/story.html`);
  await page.waitForFunction(() => window.__story?.done === true, null, { timeout: 60000 });
  state = await page.evaluate(() => window.__story);
  await page.screenshot({ path: path.join(outDir, 'story.png') });
  await page.screenshot({ path: path.join(outDir, 'story-full.png'), fullPage: true });
} catch (err) {
  problems.push(`harness: ${err.message}`);
} finally {
  await browser.close();
}

for (const r of state?.results ?? []) console.log(`${r.ok ? '✔' : '✖'} ${r.name}${r.ok ? '' : `\n    ${r.error}`}`);
for (const p of [...problems, ...(state?.pageErrors ?? [])]) console.log(`✖ ${p}`);
const failed = (state ? state.failed : 1) + problems.length;
console.log(failed ? `\n${failed} Problem(e).` : `\nSeite ok: ${state.results.length} Tests, ${state.beats} Beats in ${state.simTime.toFixed(0)} s Simulationszeit.`);
process.exit(failed ? 1 : 0);
