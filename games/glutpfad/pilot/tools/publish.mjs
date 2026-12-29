// Makes a copy of the game in the state that players get: models packed, lists and credits up to date. The repository keeps the plain files, because
// the build scripts read them.
//   node pilot/tools/publish.mjs --out <folder>                the copy, with its tools: check THIS one, e.g.
//       node <folder>/pilot/tools/check1.mjs --part player     (as a new phone sees it)        … --part play1 --url pack=1
//   node pilot/tools/publish.mjs --out <folder> --site <folder>   also a second folder that holds only what a web server needs; the chapter is its index.html
//   --chapters 3   only the first three chapters are open; the closing screen of the last one says that the rest is still to come
//   --reuse   the copy is there already, only build the second folder
// Starts a browser twice (files.mjs; through the queue on a shared machine). Both folders must be new, empty or made by this tool, and lie outside the game.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { outDir, parseArgs, ROOT } from './lib.mjs';

const args = parseArgs(), MARK = '.made-by-publish', SKIP = /^(node_modules|dev|docs|\.git|pilot\/(handover|out(\.png)?|tools\/__pycache__))(\/|$)/;
if (typeof args.out !== 'string') { console.error('--out <folder> is missing'); process.exit(2); }
const out = outDir(args.out), site = typeof args.site === 'string' ? outDir(args.site) : null;
function empty(dir) {
  if (!path.relative(ROOT, dir).startsWith('..')) { console.error(`${dir} lies inside the game`); process.exit(2); }
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
    if (!fs.existsSync(path.join(dir, MARK))) { console.error(`${dir} is not empty and not made by this tool`); process.exit(2); }
    fs.rmSync(dir, { recursive: true });
  }
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, MARK), '');
}
const run = (tool, ...more) => {
  try { return execFileSync(process.execPath, [path.join(out, 'pilot/tools', tool), ...more], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64e6 }).toString(); } catch (err) {
    console.error(`${tool} says no:\n${String(err.stdout ?? '').trim().split('\n').slice(-3).join('\n')}`); process.exit(1);
  }
};
const last = (text) => console.log(text.trim().split('\n').filter((l) => / · |→/.test(l)).slice(-2).join('\n'));

if (!args.reuse) {
  empty(out);
  fs.cpSync(ROOT, out, { recursive: true, filter: (f) => { const r = path.relative(ROOT, f); return !SKIP.test(r) && !/[?&=]/.test(r); } });
  if (args.chapters) {
    const f = path.join(out, 'pilot/src/chapters.js'), text = fs.readFileSync(f, 'utf8'), cut = text.replace(/^const OPEN = \d+;/m, `const OPEN = ${Number(args.chapters)};`);
    if (!/^const OPEN = \d+;/m.test(text)) { console.error('chapters.js has no line "const OPEN = …"'); process.exit(1); }
    fs.writeFileSync(f, cut);
  }
  last(run('pack.mjs', '--write', '--single'));
  run('credits.mjs', '--write');
  last(run('files.mjs', '--write', '--text', '--page', 'kapitel1'));             // stops here when a limit is broken or a file is missing
}
if (site) {
  empty(site);
  const files = run('files.mjs', '--text', '--page', 'kapitel1', '--plain').trim().split('\n');
  let bytes = 0;
  for (const f of files) { const to = path.join(site, f === 'kapitel1.html' ? 'index.html' : f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(out, f), to); bytes += fs.statSync(to).size; }
  console.log(`${site}: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
}
