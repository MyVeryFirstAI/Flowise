// node lab.mjs outdir jobs.json [ids,with,stick]    overlay over the game; job.load = ids, job.stick
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('REPO/games/glutpfad/pilot/tools/x.js')('playwright');
const ROOT = 'REPO/games/glutpfad', HERE = 'SCRATCH/k1/regie', OVER = process.env.PLAIN ? '/nonexistent' : HERE + '/overlay2';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const p = path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); let f = OVER + p; if (!fs.existsSync(f) && p.startsWith('/lab/')) f = HERE + '/overlay_lab' + p.slice(4); if (!fs.existsSync(f)) f = ROOT + p; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': d.length }); r.end(d); }); });
await new Promise((k) => srv.listen(8153, k));
const out = process.argv[2], jobs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), only = process.argv[4]?.split(',');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 400, height: 300 } }), errs = [];
pg.on('console', (m) => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver|fallback to software/.test(m.text())) errs.push(m.text().slice(0, 300)); }); pg.on('pageerror', (e) => errs.push('PAGE ' + e.stack?.slice(0, 600)));
const t0 = Date.now();
try {
  await pg.goto('http://localhost:8153/lab/lab.html'); await pg.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch((e) => { console.log(errs.slice(0, 6).join('\n')); throw e; });
  const series = {};
  for (const j of jobs) {
    if (only && !only.some((o) => j.name.startsWith(o))) continue;
    try {
      const ids = [j.who, ...(j.others ?? []).map((x) => x.who)];
      const have = (id) => ['human', 'halfling', 'wicht'].includes(id) || (!process.env.STICK && [ROOT, OVER].some((r) => fs.existsSync(r + '/pilot/assets/' + { elf: 'sylwen', dwarf: 'hilka', villager_elder: 'veit', villager_eldress: 'henna', villager_f: 'grete', villager_m: 'jost', wicht_speer: 'speerwicht', haeuptling: 'knacker' }[id] + '.glb')));
      await pg.evaluate(([ids, st]) => window.lab.load(ids, st), [ids, ids.filter((i) => !have(i))]);
      const r = await pg.evaluate((j) => window.lab.run(j), j);
      if (r.png) { const f = `${out}/${j.name}`; fs.writeFileSync(f + '.raw.png', Buffer.from(r.png, 'base64'));
        execFileSync('SCRATCH/pilot/venv/bin/python', ['-I', HERE + '/labpy/label.py', f + '.raw.png', f + '.png', String(r.W), String(r.H), String(r.cols), j.name, ...r.notes]); fs.unlinkSync(f + '.raw.png'); }
      if (j.series) series[j.name] = r.series;
      console.log(j.name, `body ${r.ms.toFixed(2)} ms worst ${r.worst.toFixed(1)}`, ((Date.now() - t0) / 1000).toFixed(0) + 's');
    } catch (e) { console.log(j.name, 'FAILED', String(e.message).slice(0, 700)); }
  }
  if (Object.keys(series).length) fs.writeFileSync(`${out}/series.json`, JSON.stringify(series));
  if (errs.length) console.log([...new Set(errs)].slice(0, 6).join('\n'));
} finally { await b.close(); srv.close(); }
