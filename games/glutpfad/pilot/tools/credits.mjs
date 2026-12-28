// pilot/CREDITS.md is put together from pilot/credits/*.md: introduction and the section about the runtime stay as they stand, everything between
// them comes from the parts. files.mjs refuses to go on when the two do not say the same.
//   node pilot/tools/credits.mjs            are they the same? exits with 1 when not        --write   put them together
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, ROOT } from './lib.mjs';

const ORDER = ['kael', 'sylwen', 'hilka', 'milo', 'dorf', 'gegner', 'wicht', 'motion', 'bewegung', 'world', 'haeuser', 'dinge', 'fx'], FILE = 'pilot/CREDITS.md', END = '\n## Laufzeit';
/** @returns {{text:string, now:string, parts:string[]}} text: as it should be */
export function credits() {
  const now = fs.readFileSync(path.join(ROOT, FILE), 'utf8'), dir = path.join(ROOT, 'pilot/credits'), first = now.indexOf('\n## '), last = now.indexOf(END);
  if (first < 0 || last < 0) throw new Error(`${FILE}: introduction or section about the runtime not found`);
  const there = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)), parts = [...ORDER.filter((n) => there.includes(n)), ...there.filter((n) => !ORDER.includes(n)).sort()];
  const section = (n) => { const t = fs.readFileSync(path.join(dir, `${n}.md`), 'utf8').trim(); return /^# /.test(t) ? t.replace(/^(#+) /gm, '#$1 ') : t; };          // every part begins as a section of the second order
  return { text: `${now.slice(0, first).trimEnd()}\n\n${parts.map(section).join('\n\n')}\n${now.slice(last)}`, now, parts };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { text, now, parts } = credits();
  if (text === now) console.log(`${FILE}: up to date, ${parts.length} parts`);
  else if (parseArgs().write) { fs.writeFileSync(path.join(ROOT, FILE), text); console.log(`${FILE}: written from ${parts.length} parts`); } else { console.error(`${FILE} is older than its parts: run credits.mjs --write`); process.exit(1); }
}
