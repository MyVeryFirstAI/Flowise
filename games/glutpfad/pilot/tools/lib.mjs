// Shared by the tools of the pilot: an own small server (strict CSP like a host page would set, optional folder for test
// assets), headless Chromium, and the page opened with its hooks (window.__pilot).
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DESKTOP = { width: 960, height: 540 }, MOBILE = { width: 844, height: 390 };
export const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'";
const NOISE = /GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };

export function parseArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2), next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[key] = true; else { args[key] = next; i++; }
  }
  return args;
}
export function outPath(file) { const abs = path.resolve(ROOT, file); fs.mkdirSync(path.dirname(abs), { recursive: true }); return abs; }

/** Serve the game folder; `mounts` maps URL folders to other folders. Notes every file that is asked for. */
export function serve(mounts = {}) {
  const asked = new Map();
  const server = http.createServer((req, res) => {
    const p = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const mount = Object.keys(mounts).find((m) => p.startsWith(`/${m}/`));
    const file = mount ? path.join(mounts[mount], p.slice(mount.length + 2)) : path.join(ROOT, p === '/' ? 'pilot.html' : p);
    fs.readFile(file, (err, data) => {
      asked.set(p.slice(1), err ? -1 : data.length);
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': data.length, 'Content-Security-Policy': CSP });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(Number(process.env.PILOT_PORT ?? 0), () => resolve({ base: `http://localhost:${server.address().port}/`, asked, stop: () => server.close() })));
}

/** @param {{viewport?:object, mobile?:boolean, dpr?:number, query?:object, wait?:boolean}} o `query.assets` may be a folder on disk */
export async function openPilot(o = {}) {
  const query = { hooks: 1, touch: o.mobile ? 1 : 0, ...o.query }, mounts = {};
  if (query.assets && path.isAbsolute(query.assets)) { mounts.testassets = query.assets; query.assets = 'testassets'; }
  const server = await serve(mounts), browser = await chromium.launch();
  const context = await browser.newContext({ viewport: o.viewport ?? DESKTOP, deviceScaleFactor: o.dpr ?? 1, ...(o.mobile ? { hasTouch: true, isMobile: true } : {}) });
  if (o.route) await o.route(context, server);
  const page = await context.newPage(), errors = [], warnings = [];
  page.on('console', (m) => { const t = m.text(); if (NOISE.test(t)) return; if (m.type() === 'error') errors.push(t); else if (m.type() === 'warning') warnings.push(t); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${e.stack ?? ''}`));
  const close = async () => { await browser.close(); server.stop(); };
  try {
    await page.goto(`${server.base}pilot.html?${new URLSearchParams(query)}`, { waitUntil: 'load' });
    if (o.wait !== false) {
      await page.waitForFunction(() => window.__pilot?.pilot.ready || document.getElementById('boot')?.className === 'is-error', null, { timeout: o.timeout ?? 170000 });
      const failed = await page.evaluate(() => (window.__pilot?.pilot.ready ? null : document.getElementById('boot-text')?.textContent));
      if (failed) throw new Error(`page did not start: ${failed}`);
      await page.evaluate(() => { const { G } = window.__pilot; G.game.autoPause = false; G.game.manual = true; });
    }
  } catch (err) { console.error(errors.slice(0, 4).join('\n').slice(0, 4000)); await close(); throw err; }
  return { page, browser, context, server, errors, warnings, close };
}
