// Keeps the <link rel="modulepreload"> list in index.html in step with the modules the game really imports, so browsers fetch
// them side by side instead of one level after the other, and the start screen knows how many files to expect.
//   node tools/preload.mjs            rewrite the list
//   node tools/preload.mjs --check    only compare; exit code 1 when it is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const START = '<!-- preload:start (written by tools/preload.mjs) -->', END = '<!-- preload:end -->';

/** Files reached by static imports, nearest to the entry points first. */
function modules(entries) {
  const seen = new Set(entries);
  for (const file of seen) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of code.matchAll(/^\s*(?:import|export)\b[^'"`;]*?(?:\bfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/gm)) {
      seen.add(path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1])));
    }
  }
  return [...seen];
}

const page = path.join(ROOT, 'index.html'), html = fs.readFileSync(page, 'utf8');
const entries = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]);
const list = modules(entries).map((f) => `<link rel="modulepreload" href="${f}">`).join('\n');
const next = html.replace(new RegExp(`${START.replace(/[()]/g, '\\$&')}[\\s\\S]*?${END}`), `${START}\n${list}\n${END}`);
if (process.argv.includes('--check')) {
  const same = next === html;
  console.log(same ? 'preload list is up to date' : 'preload list in index.html is out of date: run node tools/preload.mjs');
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(page, next);
console.log(`${modules(entries).length} modules listed`);
