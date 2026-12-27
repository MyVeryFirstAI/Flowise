// Exact list of the files the hosted page asks for: the page is run once in both looks and in the tier
// "ultra", and every request is noted.
//   node pilot/tools/files.mjs            sizes and paths, sums at the end (pilot.html is the page's index.html)
//   node pilot/tools/files.mjs --plain    only the paths, one per line (for publishing)
//   node pilot/tools/files.mjs --write    also refresh pilot/src/sizes.js (loading bar) and the preload list in pilot.html
// Run --write after every change of assets or modules. Exits with 1 when a file is missing or a limit is broken.
import fs from 'node:fs';
import path from 'node:path';
import { openPilot, parseArgs, ROOT } from './lib.mjs';

const args = parseArgs(), MAX_FILES = 230, MAX_MB = 26, MAX_ULTRA = 18, isUltra = (f) => f.startsWith('pilot/assets/ultra/');         // the basic set, and what only "ultra" fetches
const s = await openPilot({ viewport: { width: 320, height: 160 }, query: { quality: 'high', look: 'real' } });      // as on a computer: phones leave the finer rock out
let list;
try {
  await s.page.evaluate(async () => { await window.__pilot.setLook('old'); await window.__pilot.step(1 / 30, 3); await window.__pilot.setLook('real'); await window.__pilot.setQuality('ultra'); });
  list = [...s.server.asked].filter(([f]) => f !== 'favicon.ico');
} finally { await s.close(); }
const missing = list.filter(([, n]) => n < 0).map(([f]) => f);
const files = list.filter(([, n]) => n >= 0).map(([f, n]) => [f || 'pilot.html', n]).sort((a, b) => a[0].localeCompare(b[0]));
const also = 'pilot/CREDITS.md';                        // the info card names it: publish it with the page
if (!files.some(([f]) => f === also)) files.push([also, fs.statSync(path.join(ROOT, also)).size]);
const isAsset = (f) => f.startsWith('pilot/assets/');

if (args.write) {
  const write = (file, text) => { const abs = path.join(ROOT, file); if (fs.readFileSync(abs, 'utf8') !== text) { fs.writeFileSync(abs, text); console.error(`written: ${file}`); } };
  write('pilot/src/sizes.js', `// Bytes of the asset files, for the loading bar. Written by pilot/tools/files.mjs --write; missing entries only cost accuracy.\nexport const SIZES = {\n${files.filter(([f]) => isAsset(f)).map(([f, n]) => `  '${f}': ${n},\n`).join('')}};\n`);
  const html = fs.readFileSync(path.join(ROOT, 'pilot.html'), 'utf8');
  const links = files.filter(([f]) => f.endsWith('.js')).map(([f]) => `<link rel="modulepreload" href="${f}">`).join('\n');
  write('pilot.html', html.replace(/(<!-- preload:start[^>]*-->\n)[\s\S]*?(<!-- preload:end -->)/, (_, a, b) => `${a}${links}\n${b}`));
}

const basic = files.filter(([f]) => !isUltra(f)), rich = files.filter(([f]) => isUltra(f));
const sum = (l) => l.reduce((n, [, b]) => n + b, 0) / 1e6;
if (args.plain) console.log(files.map(([f]) => f).join('\n'));
else {
  for (const [f, n] of files) console.log(`${String(n).padStart(9)}  ${f}`);
  const assets = files.filter(([f]) => isAsset(f));
  console.log(`\n${files.length} files (at most ${MAX_FILES}), ${sum(files).toFixed(2)} MB: ${assets.length} assets ${sum(assets).toFixed(2)} MB, code ${(sum(files) - sum(assets)).toFixed(2)} MB\nbasic set ${sum(basic).toFixed(2)} MB (at most ${MAX_MB}), only for ultra ${sum(rich).toFixed(2)} MB (at most ${MAX_ULTRA})`);
}
const unused = fs.readdirSync(path.join(ROOT, 'pilot/assets'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(ROOT, path.join(e.parentPath, e.name))).filter((f) => !files.some(([g]) => g === f));
if (unused.length) console.error(`never asked for: ${unused.join(', ')}`);
if (missing.length) console.error(`MISSING: ${missing.join(', ')}`);
process.exit(missing.length || files.length > MAX_FILES || sum(basic) > MAX_MB || sum(rich) > MAX_ULTRA ? 1 : 0);
