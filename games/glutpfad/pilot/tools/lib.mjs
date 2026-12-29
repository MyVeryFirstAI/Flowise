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
/** A folder for pictures; settings of the page given in its place are a slip of the pen. */
export function outDir(name) { if (/[?&=]/.test(name)) { console.error(`--out wants a folder, not settings of the page: ${name} (those go behind --url)`); process.exit(2); } return path.resolve(ROOT, name); }
export function outPath(file) { const abs = outDir(file); fs.mkdirSync(path.dirname(abs), { recursive: true }); return abs; }

/** Serve the game folder; `mounts` maps URL folders to other folders. Notes every file that is asked for. */
export function serve(mounts = {}) {
  const asked = new Map(), breaks = new Map(), ranges = [];       // breaks: file → shares after which its next answers break off
  const server = http.createServer((req, res) => {
    const p = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const mount = Object.keys(mounts).find((m) => p.startsWith(`/${m}/`));
    const file = mount ? path.join(mounts[mount], p.slice(mount.length + 2)) : path.join(ROOT, p === '/' ? 'pilot.html' : p);
    fs.readFile(file, (err, data) => {
      asked.set(p.slice(1), err ? -1 : data.length);
      if (err) { res.writeHead(404); res.end('not found'); return; }
      const head = { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'Accept-Ranges': 'bytes', ETag: `"${data.length}"` };
      const from = Number(/^bytes=(\d+)-$/.exec(req.headers.range ?? '')?.[1] ?? 0), part = from > 0 && from < data.length && req.headers['if-range'] === head.ETag;
      const body = part ? data.subarray(from) : data, broken = breaks.get(p.slice(1));
      if (part) ranges.push([p.slice(1), from]);
      res.writeHead(part ? 206 : 200, { ...head, 'Content-Length': body.length, ...(part ? { 'Content-Range': `bytes ${from}-${data.length - 1}/${data.length}` } : {}) });
      if (broken?.length) { const n = broken.shift(); res.write(body.subarray(0, Math.floor(body.length * Math.abs(n)))); if (n >= 0) setTimeout(() => res.destroy(), 300); return; }        // breaks off, or (negative) stands still
      res.end(body);
    });
  });
  return new Promise((resolve) => server.listen(Number(process.env.PILOT_PORT ?? 0), () => resolve({ base: `http://localhost:${server.address().port}/`, asked, breaks, ranges, stop: () => server.close() })));
}

/** Both pages. @param {{file?:string, viewport?:object, mobile?:boolean, dpr?:number, query?:object, wait?:boolean}} o `file`: pilot.html or kapitel1.html; `query.assets` may be a folder on disk */
export async function openPilot(o = {}) {
  const query = { hooks: 1, touch: o.mobile ? 1 : 0, ...o.query }, mounts = {};
  if (!query.hooks) delete query.hooks;                     // the page as players have it
  if (query.assets && path.isAbsolute(query.assets)) { mounts.testassets = query.assets; query.assets = 'testassets'; }
  const server = await serve(mounts), browser = await chromium.launch();
  const context = await browser.newContext({ viewport: o.viewport ?? DESKTOP, deviceScaleFactor: o.dpr ?? 1, ...(o.mobile ? { hasTouch: true, isMobile: true } : {}) });
  if (o.route) await o.route(context, server);
  if (o.storage) await context.addInitScript((kept) => { try { for (const [k, v] of Object.entries(kept)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch { /* none */ } }, o.storage);
  const page = await context.newPage(), errors = [], warnings = [], infos = [];
  page.on('console', (m) => { const t = m.text(); if (NOISE.test(t)) return; if (m.type() === 'error') errors.push(t); else if (m.type() === 'warning') warnings.push(t); else if (m.type() === 'info') infos.push(t); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${e.stack ?? ''}`));
  const close = async () => { await browser.close(); server.stop(); };
  try {
    await page.goto(`${server.base}${o.file ?? 'pilot.html'}?${new URLSearchParams(query)}`, { waitUntil: 'load' });
    if (o.wait !== false) {
      await page.waitForFunction(() => window.__pilot?.pilot.ready || document.getElementById('boot')?.className === 'is-error', null, { timeout: o.timeout ?? 170000 });
      const failed = await page.evaluate(() => (window.__pilot?.pilot.ready ? null : document.getElementById('boot-text')?.textContent));
      if (failed) throw new Error(`page did not start: ${failed}`);
      await page.evaluate(() => { const { G } = window.__pilot; G.game.autoPause = false; G.game.manual = true; });
    }
  } catch (err) { console.error(`the page says: ${await page.evaluate(() => [...document.querySelectorAll('#boot-text, #boot-detail, #ui .k1-retry')].map((e) => e.textContent).join(' ')).catch(() => '?')}`, warnings.slice(0, 6).join('\n').slice(0, 1500)); console.error(errors.slice(0, 4).join('\n').slice(0, 4000)); await close(); throw err; }
  return { page, browser, context, server, errors, warnings, infos, close };
}

/** Route for openPilot(): counts what WebGL is asked to keep, textures and render targets, in bytes (window.__gpu). */
export const GPU_LEDGER = (context) => context.addInitScript(() => {
  Object.defineProperty(navigator, 'deviceMemory', { value: 6 });          // a phone of the middle: only with 8 GB (or on a computer) every picture comes in full size
  const G2 = WebGL2RenderingContext.prototype, size = { [0x8814]: 16, [0x881a]: 8, [0x8058]: 4, [0x8c43]: 4, [0x822e]: 4, [0x8229]: 1, [0x81a6]: 4, [0x81a5]: 2, [0x8cac]: 4, [0x88f0]: 4, [0x8c3a]: 4, [0x822b]: 2, [0x822d]: 2, [0x93b0]: 1, [0x93d0]: 1 };
  const kept = new WeakMap(), M = window.__gpu = { bytes: 0, peak: 0, seen: 0, top: [], log: [], live: new Map() };
  let unit = 0; const bound = new Map();
  const wrap = (name, f) => { const old = G2[name]; G2[name] = function (...a) { const r = old.apply(this, a); try { f(this, a); } catch { /* only counting */ } return r; }; };
  const set = (o, n, label = '') => { if (!o) return; if (n) M.live.set(o, [n, label]); else M.live.delete(o); M.bytes += n - (kept.get(o) ?? 0); if (M.bytes > M.peak) { if (M.bytes > M.seen + 2e6) { M.seen = M.bytes; M.top = [...M.live]; } M.peak = M.bytes; } M.log.push([n, kept.get(o) ?? 0]); kept.set(o, n); };
  const at = (target) => bound.get(`${unit}:${target >= 0x8515 && target <= 0x851a ? 0x8513 : target}`);
  wrap('activeTexture', (gl, [u]) => { unit = u; });
  wrap('bindTexture', (gl, [t, x]) => bound.set(`${unit}:${t}`, x));
  wrap('texStorage2D', (gl, [t, l, f, w, h]) => set(at(t), w * h * (size[f] ?? 4) * (l > 1 ? 1.333 : 1) * (t === 0x8513 ? 6 : 1), `${w}×${h} ${f.toString(16)}${l > 1 ? ' mips' : ''}`));
  wrap('texStorage3D', (gl, [t, l, f, w, h, d]) => set(at(t), w * h * d * (size[f] ?? 4) * (l > 1 ? 1.333 : 1), `${w}×${h}×${d} ${f.toString(16)}${l > 1 ? ' mips' : ''}`));
  wrap('texImage2D', (gl, a) => { const [t, l, f] = a; if (l || a.length < 9 || !a[3]) return; set(at(t), a[3] * a[4] * (size[f] ?? 4) * (t >= 0x8515 && t <= 0x851a ? 6 : 1), `${a[3]}×${a[4]} ${f.toString(16)} plain`); });
  wrap('deleteTexture', (gl, [x]) => set(x, 0));
  // models: what lies in vertex and index buffers
  let vb = new Map(); M.buffers = 0; const held = new WeakMap();
  wrap('bindBuffer', (gl, [t, x]) => vb.set(t, x));
  wrap('bufferData', (gl, [t, d]) => { const x = vb.get(t); if (!x || t === 0x88eb || t === 0x88ec) return; const n = typeof d === 'number' ? d : d?.byteLength ?? 0; M.buffers += n - (held.get(x) ?? 0); held.set(x, n); });
  wrap('deleteBuffer', (gl, [x]) => { if (x) { M.buffers -= held.get(x) ?? 0; held.delete(x); } });
  let rb = null;
  wrap('bindRenderbuffer', (gl, [, x]) => { rb = x; });
  wrap('renderbufferStorage', (gl, [, f, w, h]) => set(rb, w * h * (size[f] ?? 4), `buffer ${w}×${h} ${f.toString(16)}`));
  wrap('renderbufferStorageMultisample', (gl, [, n, f, w, h]) => set(rb, w * h * n * (size[f] ?? 4), `buffer ${w}×${h}×${n} ${f.toString(16)}`));
  wrap('deleteRenderbuffer', (gl, [x]) => set(x, 0));
});
