// Pictures of the realistic chapter: one per cutscene shot and per place, or of any moment.
//   node pilot/tools/shots1.mjs --out dir [--quality …] [--hero …] [--chapter 2] [--size 844x390] [--dpr n] [--nohud] [--slice 1/3]
//     --shots all | 5,37.2,100      cutscene beats (all their shots) or single shots beat.index      --t 0.5   share of the shot's length that has passed
//     --strip n                     n moments of each shot instead of one, evenly over its length
//     --places all | dorfplatz,163,320:1.2   places (poi or x,z), ":" yaw of the camera      --beat n   step of the script the places are seen at (default: as on the way)
//     --title                       title, choice of hero, settings, closing screen        --upright   phone held upright
//     --wait s   seconds of play before a place is taken     --eval js   run with P = window.__pilot before each picture
// Without --shots, --places and --title: everything. Prints draw calls and triangles per picture.
import fs from 'node:fs';
import path from 'node:path';
import { outDir, openPilot, parseArgs, ROOT, MOBILE } from './lib.mjs';

const args = parseArgs(), all = !args.shots && !args.places && !args.title, dir = outDir(args.out ?? 'pilot/out');
fs.mkdirSync(dir, { recursive: true });
let [w, h] = args.size ? args.size.split('x').map(Number) : [MOBILE.width, MOBILE.height];
if (args.upright) [w, h] = [Math.min(w, h), Math.max(w, h)];
const PLACES = Number(args.chapter) === 2 ? ['start', 'gespaltene', 'krumme', 'senke', 'teich', 'koehlerplatz', 'wegstein', 'schlucht', 'schluchtende', 'mondlichtung', 'exit']
  : ['start', 'heuacker', 'bachbruecke', 'suedtor', 'dorfplatz', 'lampenhaus', 'kuemmelhof', 'obstgarten', 'hangweg', 'feuerhuegel', 'nordtor', 'exit'];
const s = await openPilot({ file: 'kapitel1.html', viewport: { width: w, height: h }, mobile: !args.desktop, dpr: Number(args.dpr ?? 1), timeout: 240000,
  query: { quality: args.quality ?? 'high', ...(args.title ? {} : { hero: args.hero ?? 'human', beat: args.beat ?? (args.chapter ? 0 : 5) }), ...(args.chapter ? { chapter: args.chapter } : {}), ...(args.assets ? { assets: args.assets } : {}) } });
let bad = 0;
const p = s.page;
if (args.nohud) await p.addStyleTag({ content: '#ui, #pilot { opacity: 0 !important; }' });
async function take(name) {
  if (args.eval) { const r = await p.evaluate(`(async () => { const P = window.__pilot, G = P.G; ${args.eval} })()`); if (r !== undefined) console.log('  ', JSON.stringify(r)); }
  const st = await p.evaluate(() => { const P = window.__pilot, d = P.draw(1), w = P.pilot.director?.state; return { ...d, who: w?.on ? w.target?.npcId ?? w.target?.typeId ?? w.target?.classId ?? (w.target ? 'milo' : 'nobody') : '', mood: P.pilot.mood.name, naked: P.audit().naked }; });
  const file = path.join(dir, `${name}.png`);
  await p.screenshot({ path: file, timeout: 90000 });
  console.log(`${file}  ${st.calls} calls, ${Math.round(st.triangles / 1e3)}k, light ${st.mood}${st.who ? `, sharp on ${st.who}` : ''}${st.naked.length ? `, no body: ${st.naked.join(' ')}` : ''}`);
}
const sliced = (list) => { const [k, n] = String(args.slice ?? '1/1').split('/').map(Number); return list.filter((_, i) => i % n === k - 1); };
try {
  if (args.shots || all) {
    const beats = await p.evaluate(() => window.__pilot.beats), jobs = [];
    const wanted = all || args.shots === 'all' ? beats.map((b) => String(b.beat)) : String(args.shots).split(',');
    for (const x of sliced(wanted)) { const [n, i] = x.split('.'), b = beats.find((e) => String(e.beat) === n); if (!b) { console.log(`no cutscene at step ${n}`); continue; } for (let k = 0; k < b.shots; k++) if (i === undefined || +i === k) jobs.push([b, k]); }
    for (const [b, i] of jobs) {
      const n = Number(args.strip ?? 1);
      for (let k = 0; k < n; k++) {
        const share = n > 1 ? (k + 0.5) / n : Number(args.t ?? 0.5);
        const there = await p.evaluate(([n, i, t]) => window.__pilot.freeze(n, i, t), [b.beat, i, Math.max(0.05, (b.seconds[i] ?? 3) * share)]);
        if (there) await take(`shot-${b.beat}-${i}${n > 1 ? `-${k}` : ''}`); else console.log(`cutscene ${b.beat}, shot ${i}, ${share}: not reached`);
      }
    }
    await p.evaluate(() => window.__pilot.thaw());
  }
  if (args.places || all) for (const x of sliced(all || args.places === 'all' ? PLACES : args.places.split(/,(?=[a-z])|;/i))) {
    const [at, yaw] = x.split(':');
    await p.evaluate(async ([at, yaw, beat, wait]) => {
      const P = window.__pilot, { G } = P;
      P.hush(false);
      if (beat === null) await P.begin({ hero: G.profile.classId, at, difficulty: 'story' }); else P.go(at);
      P.hush();
      const y = yaw === undefined ? G.player.yaw : +yaw;
      G.cam.yaw = y; for (let i = 0; i < wait * 30; i++) { if (i % 10 === 0) P.skip(); G.game.manual = true; G.game.frame(1 / 30, false); if (i % 3 === 0) P.follow(); if (yaw !== undefined) G.cam.yaw = y; if (i % 10 === 9) await new Promise((r) => setTimeout(r)); }
    }, [at, yaw, args.beat ?? null, Number(args.wait ?? 1.5)]);
    await take(`place-${at.replace(',', '_')}${yaw ? `-${yaw}` : ''}`);
  }
  if (args.title || all) {
    const tick = (n) => p.evaluate(async (n) => { const P = window.__pilot; for (let i = 0; i < n; i++) { P.G.game.manual = true; P.G.game.frame(1 / 30, false); await new Promise((r) => setTimeout(r, 12)); } }, n);
    if (all) { await p.evaluate(() => window.__pilot.G.game.toTitle()); await tick(20); }
    await tick(15); await take('title');
    const click = (label) => p.evaluate((label) => { const b = [...document.querySelectorAll('#ui button')].filter((x) => x.offsetParent && x.textContent.trim().startsWith(label)).pop(); b?.click(); return !!b; }, label);
    await click('Einstellungen'); await tick(15); await take('settings');
    await p.evaluate(() => document.querySelector('#ui .gp-screen:last-child .gp-button--icon')?.click()); await tick(10);
    await click('Neues Spiel'); await tick(10); await click('Neu beginnen'); await tick(60); await take('heroes');
    await p.evaluate(() => { const c = document.querySelectorAll('#ui .gp-select .gp-class'); c[2]?.click(); }); await tick(12); await take('heroes-2');
    await p.evaluate(() => { [...document.querySelectorAll('#ui .gp-select .gp-button--primary')].pop()?.click(); }); await tick(20); await take('ultra-question');
    if (!all) { await click('Bei'); const t = Date.now(); while (Date.now() - t < 90000 && !(await p.evaluate(() => { const { G } = window.__pilot; return G.chapter && !G.game.loading; }))) await tick(5); }
    await tick(20); await take('begin');
    await p.evaluate(() => { const { G } = window.__pilot; window.__pilot.skip(); G.game.finishChapter(); }); await tick(50); await take('closing');
  }
  const errors = [...new Set(s.errors)].filter((e) => !/404/.test(e));
  if (errors.length) { bad = 1; console.log(`errors:\n${errors.slice(0, 6).join('\n').slice(0, 4000)}`); }
} catch (err) { bad = 1; console.error('failed:', err.message.slice(0, 1500), s.errors.slice(0, 3).join('\n').slice(0, 2000)); } finally { await s.close(); }
process.exit(bad);
