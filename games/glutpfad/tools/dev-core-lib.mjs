// Shared helpers of the test tools (shot, autoplay, smoke): own static server on a free port, headless browser,
// console capture, and opening the game with debug parameters.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// playwright is installed globally (NODE_PATH); only CommonJS resolution honours NODE_PATH.
const { chromium } = createRequire(import.meta.url)('playwright');

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DESKTOP = { width: 960, height: 540 };
export const MOBILE = { width: 844, height: 390 };

/** Console noise of the software GL driver that says nothing about the game. */
const NOISE = /GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/;

/** Parse `--key value` / `--flag` arguments into an object. */
export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { args._.push(a); continue; }
    const key = a.slice(2), next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[key] = true;
    else { args[key] = next; i++; }
  }
  return args;
}

/** `--flags vargaSpared,ghostRested=false,borgrimGift=ruestung` → {vargaSpared: true, ghostRested: false, borgrimGift: 'ruestung'}. */
export function parseFlags(text) {
  const flags = {};
  for (const part of typeof text === 'string' ? text.split(',') : []) {
    const [key, value = 'true'] = part.split('=');
    if (key) flags[key] = value === 'true' ? true : value === 'false' ? false : value;
  }
  return flags;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}

/** Start tools/serve.mjs on a free port. @returns {Promise<{port:number, base:string, stop():void}>} */
export async function startServer() {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  process.once('exit', () => child.kill());      // also when the tool dies of an uncaught error
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 8000);
    child.stdout.on('data', () => { clearTimeout(timer); resolve(); });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`server exited with code ${code}`)); });
  });
  return { port, base: `http://localhost:${port}/`, stop: () => child.kill() };
}

/**
 * Launch headless Chromium with one page. Console errors and page errors are collected in `errors`
 * (warnings in `warnings`).
 * @param {{mobile?:boolean, viewport?:{width:number,height:number}, args?:string[]}} [o] args: extra Chromium flags
 */
export async function openBrowser(o = {}) {
  const browser = await chromium.launch(o.args ? { args: o.args } : undefined);
  const viewport = o.viewport ?? (o.mobile ? MOBILE : DESKTOP);
  const context = await browser.newContext(o.mobile
    ? { viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
    : { viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], warnings = [];
  page.on('console', (m) => {
    const text = m.text();
    if (NOISE.test(text)) return;
    if (m.type() === 'error') errors.push(text);
    else if (m.type() === 'warning') warnings.push(text);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return { browser, context, page, errors, warnings, close: () => browser.close() };
}

/**
 * Open the game page with debug hooks and wait until window.__glut is ready.
 * @param {import('playwright').Page} page @param {string} base server base URL
 * @param {Object<string,string|number|boolean>} [params] extra URL parameters (class, chapter, quality, …)
 */
export async function openGame(page, base, params = {}) {
  const q = new URLSearchParams({ debug: '1', mute: '1', ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v === true ? 1 : v)])) });
  await page.goto(`${base}index.html?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__glut || document.getElementById('boot')?.className === 'is-error', null, { timeout: 60000 });
  const failed = await page.evaluate(() => (window.__glut ? null : document.getElementById('boot-text')?.textContent));
  if (failed) throw new Error(`game did not boot: ${failed}`);
  await page.evaluate(() => window.__glut.ready.then(() => true));
}

/** Make sure the directory of `file` exists and return the absolute path. */
export function outPath(file) {
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  return abs;
}
