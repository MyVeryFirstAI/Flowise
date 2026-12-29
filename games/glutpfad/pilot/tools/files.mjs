// Exact list of the files a hosted page asks for: the page is run once through everything it can do (both looks or the whole
// chapter with all three heroes, and the tier "ultra"), and every request is noted.
//   node pilot/tools/files.mjs [--page pilot|kapitel1]    sizes and paths, sums at the end (the page itself is the hosted index.html); both pages without --page
//   node pilot/tools/files.mjs --page kapitel1 --plain    only the paths, one per line (for publishing)
//   node pilot/tools/files.mjs --text                      counts only text (modules, styles) as servers send it, compressed
//   node pilot/tools/files.mjs --packed                   counts models as they will be after pack.mjs --write, and text as servers send it (gzip)
//   node pilot/tools/files.mjs --write                    also refresh pilot/src/sizes.js (loading bar, one list for both pages) and the preload list of the page
// Starts a browser (through the queue on a shared machine). Run --write after every change of assets or modules. Exits with 1 when a file is missing or a limit is broken.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { credits } from './credits.mjs';
import { openPilot, parseArgs, ROOT } from './lib.mjs';

const args = parseArgs(), ULTRA = /^pilot\/assets\/ultra\//, ASSET = /^pilot\/assets\//;
const PAGES = {
  pilot: { html: 'pilot.html', files: 230, basic: 26, ultra: 18 },
  // one journey with one hero through one chapter: what is there before the first scene, all of it, and what ultra adds
  kapitel1: { html: 'kapitel1.html', files: 460, basic: 42, first: 30, ultra: 20, all: 220, single: 25, chapters: Object.fromEntries([2, 3, 4, 5].map((n) => [n, { basic: 48, first: 34, ultra: 22 }])) },
};
const say = (text) => (args.plain ? console.error(text) : console.log(text));
/** Bytes that travel. */
const COUNTED = args.packed ? /\.(glb|bin|js|css|html|json|md)$/ : args.text ? /\.(js|css|html|md)$/ : null;
const size = (f, n) => (COUNTED?.test(f) && n > 0 && fs.existsSync(path.join(ROOT, f)) ? Math.min(n, gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length) : n);
const { PACK } = await import('../src/pack.js');
if (PACK) {                                              // the pack must hold what lies beside it
  const all = fs.readFileSync(path.join(ROOT, PACK.file)), old = Object.entries(PACK.list).filter(([f, [from, n]]) => { const abs = path.join(ROOT, f); return !fs.existsSync(abs) || !fs.readFileSync(abs).equals(all.subarray(from, from + n)); });
  if (old.length) { console.error(`layers.pack is older than ${old.length} of its pictures: run pack.mjs --write`); process.exit(1); }
}
let bad = 0;
const known = {};
{ const { text, now } = credits(); if (text !== now) { console.error('pilot/CREDITS.md is older than its parts: run credits.mjs --write'); process.exit(1); } }

for (const name of args.page ? [args.page] : Object.keys(PAGES)) {
  const limit = PAGES[name], asked = await (name === 'pilot' ? runPilot() : runChapter());
  const missing = [...asked.all].filter(([f, n]) => n < 0 && f !== 'favicon.ico').map(([f]) => f);
  const files = [...asked.all].filter(([, n]) => n >= 0).map(([f, n]) => [f || limit.html, size(f, n)]).sort((a, b) => a[0].localeCompare(b[0]));
  const also = 'pilot/CREDITS.md';                      // names the sources: publish it with the page
  if (!files.some(([f]) => f === also)) files.push([also, fs.statSync(path.join(ROOT, also)).size]);
  for (const [f, n] of files) if (ASSET.test(f)) known[f] = n;
  if (args.write) {
    const html = fs.readFileSync(path.join(ROOT, limit.html), 'utf8'), tests = /src\/(hooks|debug\/)/;
    const links = files.filter(([f]) => f.endsWith('.js') && !tests.test(f)).map(([f]) => `<link rel="modulepreload" href="${f}">`).join('\n');
    write(limit.html, html.replace(/(<!-- preload:start[^>]*-->\n)[\s\S]*?(<!-- preload:end -->)/, (_, a, b) => `${a}${links}\n${b}`));
  }
  const mb = (l) => l.reduce((n, [, b]) => n + b, 0) / 1e6, isHero = (id) => ([f]) => f === `pilot/assets/${id}.glb` || f === `pilot/assets/ultra/${id}.glb`;
  if (args.plain) { console.log(files.map(([f]) => f).join('\n')); } else for (const [f, n] of files) console.log(`${String(n).padStart(9)}  ${f}`);
  const heroes = ['kael', 'sylwen', 'hilka'];
  const parts = [[name === 'pilot' ? '' : 'chapter 1: ', asked.one ?? asked.all, asked.first, limit], ...Object.entries(limit.chapters ?? {}).filter(([n]) => asked[n]).map(([n, l]) => [`chapter ${n}: `, asked[n].all, asked[n].first, l])];
  const rules = [
    [files.length <= limit.files, `${files.length} files (at most ${limit.files})`], [!limit.all || mb(files) <= limit.all, `${mb(files).toFixed(2)} MB in all${limit.all ? ` (${limit.all})` : ''}`]];
  for (const [label, map, first, limit] of parts) {
  const own = files.filter(([f]) => map.has(f) || f === PAGES[name].html || f === also), basic = own.filter(([f]) => !ULTRA.test(f)), rich = own.filter(([f]) => ULTRA.test(f));
  const largest = heroes.map((h) => [h, mb(basic.filter(isHero(h)))]).sort((a, b) => b[1] - a[1])[0], others = (l) => (name === 'pilot' ? l : l.filter((e) => !heroes.some((h) => h !== largest[0] && isHero(h)(e))));
  const one = mb(others(basic)), more = mb(others(rich));
  rules.push([one <= limit.basic, `${label}${name === 'pilot' ? 'basic set' : `one journey with ${largest[0]}`} ${one.toFixed(2)} MB (${limit.basic})`], [more <= limit.ultra, `ultra adds ${more.toFixed(2)} MB (${limit.ultra})`]);
  if (limit.first) rules.push([first / 1e6 <= limit.first, `before the first scene ${(first / 1e6).toFixed(2)} MB (${limit.first})`]);
  }
  if (limit.single) { const big = files.filter(([, n]) => n > limit.single * 1e6); rules.push([!big.length, `largest file ${(Math.max(...files.map((f) => f[1])) / 1e6).toFixed(2)} MB (${limit.single})`]); }
  say(`\n${limit.html}: ${rules.map(([ok, t]) => `${ok ? '' : 'TOO MUCH '}${t}`).join(' · ')}`);
  if (rules.some(([ok]) => !ok)) bad = 1;
  if (missing.length) { bad = 1; console.error(`MISSING: ${missing.join(', ')}`); }
}
function write(file, text) { const abs = path.join(ROOT, file); if (fs.readFileSync(abs, 'utf8') !== text) { fs.writeFileSync(abs, text); console.error(`written: ${file}`); } }
if (args.write) {
  if (args.page) for (const m of fs.readFileSync(path.join(ROOT, 'pilot/src/sizes.js'), 'utf8').matchAll(/'([^']+)': (\d+)/g)) if (!(m[1] in known) && fs.existsSync(path.join(ROOT, m[1]))) known[m[1]] = fs.statSync(path.join(ROOT, m[1])).size;
  write('pilot/src/sizes.js', `// Bytes of the asset files, for the loading bar. Written by pilot/tools/files.mjs --write; missing entries only cost accuracy.\nexport const SIZES = {\n${Object.entries(known).sort((a, b) => a[0].localeCompare(b[0])).map(([f, n]) => `  '${f}': ${n},\n`).join('')}};\n`);
}
if (!args.page) {
  const unused = fs.readdirSync(path.join(ROOT, 'pilot/assets'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(ROOT, path.join(e.parentPath, e.name))).filter((f) => !(f in known));
  if (unused.length) console.error(`never asked for: ${unused.join(', ')}`);
}
process.exit(bad);

async function runPilot() {
  const s = await openPilot({ viewport: { width: 320, height: 160 }, query: { quality: 'high', look: 'real', pack: 1 } });      // as on a computer: phones leave the finer rock out
  try {
    await s.page.evaluate(async () => { await window.__pilot.setLook('old'); await window.__pilot.step(1 / 30, 3); await window.__pilot.setLook('real'); await window.__pilot.setQuality('ultra'); });
    return { all: new Map(s.server.asked) };
  } finally { await s.close(); }
}
/** Every chapter on a page of its own: what one of them asks for is what somebody downloads who plays it. Two pages at a time. */
async function runChapter() {
  const { CHAPTERS } = await import('../src/chapters.js'), got = {}, line = CHAPTERS.map((_, i) => i + 1);
  await Promise.all([0, 1].map(async () => { while (line.length) { const n = line.shift(); got[n] = await visit(n); } }));
  return { ...got, all: new Map(Object.values(got).flatMap((g) => [...g.all])), one: got[1].all, first: got[1].first };
}
async function visit(chapter) {
  const tests = /src\/(pilot\/)?(hooks\.js|debug\/)|pilot\/src\/hooks\.js/, { chapterInfo } = await import('../src/chapters.js');
  const s = await openPilot({ file: 'kapitel1.html', viewport: { width: 320, height: 160 }, timeout: 300000, query: { quality: 'high', hero: 'human', beat: 0, pack: 1, chapter } });
  try {
    // whoever comes later is only asked for when the curtain is up (cast.js), but this page is looked at a moment after that
    const later = /pilot\/assets\/(?!(kael|sylwen|hilka|milo|things)\.glb)\w+\.glb$/, sum = () => [...s.server.asked].filter(([f, n]) => n > 0 && !tests.test(f) && !later.test(f)).reduce((n, [f, b]) => n + size(f, b), 0), first = sum();
    const finer = fs.readdirSync(path.join(ROOT, 'pilot/assets/ultra')).filter((f) => f.endsWith('.glb') && f !== 'world.glb');
    await s.page.evaluate(async ([chapter, parts, finer, faces]) => {
      const P = window.__pilot, { prepareCharacter, BODIES } = await import('./pilot/src/realCharacter.js'), { heroPicture, faceOf } = await import('./pilot/src/faces.js');
      await P.everybody(200000);
      for (const id of ['human', 'elf', 'dwarf']) { await prepareCharacter(id); await heroPicture(id); await faceOf(id); }
      for (const id of ['halfling', ...parts, ...(chapter === 4 ? ['gerda', 'arnt', 'rupp', 'tamme', 'hanne'] : [])]) if (faces.includes(id)) await faceOf(id);          // creatures without a line have none; the people of chapter 4 share bodies, not faces
      for (const id of parts) await prepareCharacter(id);                // whoever comes in later steps
      await P.setQuality('ultra'); await P.step(1 / 30, 5);
      const { loadAsset } = await import('./pilot/src/glb.js');          // the finer figures of whoever does not stand there now
      for (const n of finer) if (['elf', 'dwarf', ...parts].some((id) => BODIES[id]?.file?.endsWith(`/${n}`))) await loadAsset(`pilot/assets/ultra/${n}`);
      await new Promise((r) => setTimeout(r, 1500));
    }, [chapter, chapterInfo(chapter - 1).parts.map((p) => p.id), finer, fs.readdirSync(path.join(ROOT, 'pilot/assets/faces')).map((f) => f.replace('.webp', ''))]);
    return { all: new Map([...s.server.asked].filter(([f]) => !tests.test(f))), first };
  } finally { await s.close(); }
}
