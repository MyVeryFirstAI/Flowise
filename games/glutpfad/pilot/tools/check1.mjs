// Does the realistic chapter work? Every part is a page of its own, takes about a minute, and they may run side by side (PILOT_PORT
// must differ or be unset). Exits with 1 when something is wrong.
//   node pilot/tools/check1.mjs --part <name> [--hero elf|dwarf|human] [--quality …] [--lenient] [--verbose]
//     door      first start as on a new phone: title, hero, question about ultra, settings are kept, going on with a saved journey
//     play1     an automatic player from the first step to the lamp house (real script, real controls, story difficulty)
//     play2     … from there to the orchard           play3  … to the hill          play4  … the chief, the fire, the gate, closing screen
//     defeat    the hero falls, gets up at the checkpoint, twice; nothing is left behind
//     travel    from the end of the chapter before over the camp into this one, there and back
//     again     closing screen → "Noch einmal", then "Anderer Held": two runs, same memory
//     shots     budgets, old figures and faces in every shot of every cutscene; --slice 1/3 … 3/3 splits it
//     places    budgets and traces of the old look at 14 places in 2 directions
//     memory    bytes of textures and targets on the way (--quality ultra for the big one)
//     squeeze   packed pictures on phones: equal to the originals; a chip that packs or shows them wrongly keeps the originals
//     player    as a new phone sees it: without hooks, with the pack of small pictures, under the real names of the saves (--index: the page is index.html)
//     broken    files that fail: once, always, during the game; a line that breaks off or stands still
//     away      the page in the background and back; the device takes the graphics away
//   --url k=v&…  further settings of the page, e.g. squeeze=0
//   --mortal    play1 to play4: the player can be hurt and falls (difficulty normal), gets up at the checkpoint and goes on
//   --lenient   bodies whose files do not exist yet are only told, not counted as wrong
//   node pilot/tools/check1.mjs --list   names of all parts
import fs from 'node:fs';
import { openPilot, parseArgs, MOBILE, GPU_LEDGER } from './lib.mjs';
import { CHAPTERS } from '../src/chapters.js';

const args = parseArgs(), hero = args.hero ?? 'human', quality = args.quality ?? 'high';
const SMALL = { width: 422, height: 195 };                  // the shape of a phone, a quarter of its pixels
/** What differs between the chapters: places, steps to begin at, parts to play. */
const C = {
  1: { places: ['start', 'heuacker', 'weggabel', 'bachbruecke', 'suedtor', 'dorfplatz', 'lampenhaus', 'kuemmelhof', 'obstgarten', 'hangweg', 'feuerhuegel', 'hillNord', 'nordtor', 'exit'],
    play: [[0, 34], [34, 60], [60, 76], [76, 999]], end: 118, defeat: 26, again: 104, early: 8, shots: 5, look: 67, memory: [0, 26, 34, 67, 76, 104], change: 26, squeeze: [12, 'dorfplatz'], away: 26 },
  2: { places: ['start', 'gespaltene', 'krumme', 'senke', 'teich', 'koehlerplatz', 'wegstein', 'schlucht', 'schluchtmitte', 'schluchtende', 'mondlichtung', 'exit'],
    play: [[0, 20], [20, 50], [50, 71], [71, 999]], end: 80, defeat: 11, again: 81, early: 5, shots: 2, look: 48, memory: [0, 11, 23, 40, 54, 66, 75, 84], change: 23, squeeze: [20, 'krumme'], away: 11 },
  3: { places: ['start', 'torfstich', 'faehrhaus', 'dachspitze', 'damm', 'weidenhuegel', 'schleuse', 'turmufer', 'kahlinsel', 'notfeuerinsel'],
    play: [[0, 19], [19, 42], [42, 66], [66, 999]], end: 82, defeat: 4, again: 82, early: 5, shots: 10, look: 16, memory: [0, 4, 16, 28, 41, 59, 70, 82], change: 16, squeeze: [13, 'faehrhaus'], away: 4 },
  4: { places: ['start', 'karren', 'zollhaus', 'terrasse', 'steinkreis', 'aussicht', 'lager', 'hof', 'zolltor', 'schrein', 'zollstein', 'kinderhuette'],
    play: [[0, 29], [29, 56], [56, 71], [71, 999]], end: 120, defeat: 27, again: 120, early: 6, shots: 21, look: 52, memory: [0, 12, 27, 41, 63, 70, 91, 105, 121], change: 27, squeeze: [100, 'schrein'], away: 12 },
  5: { places: ['start', 'weiche', 'gleisende', 'schmelze', 'tor', 'kaue', 'kaueNord', 'kammer', 'schacht', 'sperre', 'halle', 'grotte', 'nische'],
    play: [[0, 27], [27, 66], [66, 91], [91, 999]], end: 114, defeat: 26, again: 114, early: 7, shots: 48, look: 68, memory: [0, 8, 26, 48, 64, 79, 91, 96, 114], change: 26, squeeze: [11, 'weiche'], away: 8 },
}[Number(args.chapter) || 1];
const PLACES = C.places;
const LIMIT = quality === 'ultra' ? { calls: 300, triangles: 1.6e6, bytes: 560e6 } : { calls: 190, triangles: 750e3, bytes: 400e6 };
const file = 'kapitel1.html';
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${text}`); };
const soft = (ok, text) => (args.lenient ? console.log(`${ok ? 'ok  ' : 'yet '}  ${text}`) : say(ok, text));
const only = (list) => [...new Set(list)];
/** Files that do not exist yet are no error of the page while people still make them. */
const real = (errors) => only(errors).filter((e) => !(args.lenient && /404/.test(e)));
const quiet = (s) => { const e = real(s.errors); say(!e.length, `no errors in the console${e.length ? `:\n${e.slice(0, 6).join('\n').slice(0, 3000)}` : ''}`); const w = only(s.warnings).filter((x) => !/KHR_parallel|no realistic body/.test(x)); if (w.length) console.log(`      warnings: ${w.slice(0, 6).join('\n                ').slice(0, 1200)}`); };
const open = (query = {}, more = {}) => openPilot({ file, viewport: SMALL, mobile: true, timeout: 240000, query: { quality, ...(args.chapter ? { chapter: args.chapter } : {}), ...(args.lenient ? {} : { strict: 1 }), ...Object.fromEntries(new URLSearchParams(args.url || '')), ...query }, ...more });

// ───────────────────────────── parts ─────────────────────────────

/** Runs in the page: play on until `to` (index of a step), the closing screen, or `limit` seconds of game time. */
const play = async ({ to, limit, mortal, patience }) => {
  const P = window.__pilot, { G } = P, t0 = G.time, out = { from: G.script.beatIndex, deaths: 0, naked: new Set(), old: {}, wrong: {}, held: 0, stuck: [], calls: 0, tris: 0, seen: [] };
  const beat0 = () => G.script.beatIndex; let before = [];
  await P.player(true); window.__glut.god(!mortal);
  const wall = performance.now();
  for (let i = 0; ; i++) {
    if (P.pilot.held) { out.held++; await new Promise((r) => setTimeout(r, 30)); }
    G.game.frame(1 / 30, false);
    if (i % 3 === 0) P.follow();
    if (i % 60 === 0) {
      P.draw(1, 0); const two = [P.draw(1, 0), P.draw(1, 0)], s = two[0].triangles > two[1].triangles ? two[0] : two[1], a = P.audit();      // the first picture after a leap lays every shadow map anew, as after a cut; what counts is the way on
      out.calls = Math.max(out.calls, two[0].calls, two[1].calls); if (s.triangles > out.tris) out.where = `step ${beat0()} at ${G.player.pos.x.toFixed(0)},${G.player.pos.z.toFixed(0)}, ${G.enemies.length} foes, world ${JSON.stringify(P.pilot.world?.stats?.kinds ?? {}).slice(0, 300)}`; out.tris = Math.max(out.tris, s.triangles);
      a.naked.forEach((n) => out.naked.add(n)); Object.assign(out.old, a.old); if (!G.game.loading && G.state === 'playing') { const now = a.wrong.map((w) => w.replace(/-?\d+\.\d+/, '#')); a.wrong.forEach((w, k) => { if (before.includes(now[k])) out.wrong[now[k]] = `${w} (step ${beat0()})`; }); before = now; }          // twice in a row: a leap is none
      await new Promise((r) => setTimeout(r));
    } else if (i % 12 === 0) await new Promise((r) => setTimeout(r));
    if (G.state === 'dead') { out.deaths++; document.querySelector('#ui .gp-over .gp-button--primary')?.click(); for (let k = 0; k < 200 && G.game.loading !== false; k++) await new Promise((r) => setTimeout(r, 50)); }
    const beat = G.script.beatIndex;
    if (document.querySelector('.k1-end')) { out.end = true; break; }
    if (!G.game.loading && beat >= to) break;
    if (G.time - t0 > limit) { out.late = G.script.describe(); break; }
    if (performance.now() - wall > patience) { out.late = `clock: ${G.script.describe()}`; break; }
  }
  const bot = await P.player(false);
  Object.assign(out, { to: G.script.beatIndex, seconds: Math.round(G.time - t0), wall: Math.round((performance.now() - wall) / 1000), naked: [...out.naked], stuck: bot.stuckLog.map((x) => `${x.beat}: ${x.reason}`), state: G.state });
  return out;
};
async function playing(from, to, limit) {
  const s = await open({ hero, beat: from, ...(args.mortal ? { difficulty: 'normal' } : {}) });
  try {
    const r = await s.page.evaluate(play, { to, limit, mortal: !!args.mortal, patience: quality === 'ultra' ? 900e3 : 420e3 });
    say(r.end || (r.to >= to && !r.late), `${hero}: step ${r.from} to ${r.end ? 'the closing screen' : r.to}, ${r.seconds} s of play in ${r.wall} s${r.late ? ` – too slow or stuck: ${r.late}` : ''}`);
    if (to > C.end) say(!!r.end, 'the closing screen comes');
    if (r.stuck.length) console.log(`      stuck for a while: ${r.stuck.join(' | ').slice(0, 600)}`);
    soft(!r.naked.length, `everybody has a realistic body${r.naked.length ? `, except ${r.naked.join(', ')}` : ''}`);
    say(!Object.keys(r.old).length, `no old thing is drawn${Object.keys(r.old).length ? `: ${JSON.stringify(r.old).slice(0, 700)}` : ''}`);
    { const w = Object.values(r.wrong); say(!w.length, `everybody is to be seen and stands on the ground${w.length ? `, except ${w.slice(0, 6).join(' | ')}` : ''}`); }
    say(r.calls <= LIMIT.calls && r.tris <= LIMIT.triangles, `on the way at most ${r.calls} draw calls (${LIMIT.calls}), ${Math.round(r.tris / 1e3)}k triangles (${LIMIT.triangles / 1e3}k)`);
    if (args.verbose || r.tris > LIMIT.triangles) console.log(`      most triangles: ${r.where}`);
    console.log(`      the game had to wait for figures in ${r.held} frames, defeats: ${r.deaths}`);
    quiet(s);
  } finally { await s.close(); }
}
const mem = () => { const P = window.__pilot; P.draw(2); const i = P.G.renderer.three.info; let n = 0; P.G.scene.traverse(() => n++); return { g: i.memory.geometries, t: i.memory.textures, p: i.programs.length, objects: n, bodies: P.bodies.size, nodes: document.querySelectorAll('#ui *').length }; };
const text = (m) => `${m.g} geometries, ${m.t} textures, ${m.p} programs, ${m.objects} objects, ${m.bodies} bodies`;
const same = (a, b) => b.g <= a.g + 3 && b.t <= a.t + 3 && b.p <= a.p + 3 && b.objects - a.objects < 40 && b.bodies <= a.bodies + 1;
/** Wait in the page for something, with the game running by hand. */
const until = (s, js, limit = 90000) => s.page.evaluate(`(async () => { const P = window.__pilot, G = P.G, t = performance.now(); while (!(${js})) { if (performance.now() - t > ${limit}) return false; G.game.manual = true; G.game.frame(1 / 30, false); await new Promise((r) => setTimeout(r, 15)); } return true; })()`);
const press = (s, label) => s.page.evaluate((label) => { const b = [...document.querySelectorAll('#ui button, #pilot button')].filter((x) => x.offsetParent && x.textContent.trim().startsWith(label)).pop(); if (!b) return false; b.click(); return true; }, label);

const PARTS = {
  async door() {
    let kept = {};
    const s = await openPilot({ file, viewport: MOBILE, mobile: true, timeout: 240000, query: {} });
    try {
      const p = s.page, G = (js) => p.evaluate(`(() => { const G = window.__pilot.G; return ${js}; })()`);
      say(await G("G.state === 'title' && !!document.querySelector('#ui .gp-title')"), 'starts with the title');
      say(await G("G.renderer.quality === 'high' && G.settings.quality === 'high'"), 'a new phone starts with "Hoch"');
      const a = await p.evaluate(() => { window.__pilot.draw(1); return window.__pilot.audit(); });
      say(!Object.keys(a.old).length, `no old thing behind the title${Object.keys(a.old).length ? `: ${JSON.stringify(a.old).slice(0, 400)}` : ''}`);
      say(await press(s, 'Neues Spiel') && await until(s, "document.querySelectorAll('#ui .gp-select .gp-class').length === 3"), 'the choice shows three heroes');
      soft(await until(s, "document.querySelectorAll('#ui .gp-class__portrait.is-real').length === 3", 12000), 'with three realistic pictures');
      await p.evaluate(() => { document.querySelectorAll('#ui .gp-select .gp-class')[2].click(); });
      await until(s, "true"); await p.waitForTimeout(400);
      say(await p.evaluate(() => { const b = [...document.querySelectorAll('#ui .gp-select .gp-button--primary')].pop(); b?.click(); return !!b; }), 'a hero is chosen');
      say(await until(s, "document.querySelector('#ui .k1-ultra')", 15000), 'the question about ultra comes once');
      say(await press(s, 'Bei „Hoch“'), '"Hoch" stays');
      say(await until(s, "G.state === 'cutscene' || (G.state === 'playing' && !G.game.loading && G.time > 1)", 120000), 'the chapter begins');
      say(await G("G.profile.classId === 'human' && G.player.visual.real?.active && G.halfling.visual.real?.active"), 'Kael and Milo are realistic');
      kept = await p.evaluate(() => { const o = {}; window.__pilot.G.save.flush?.(); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
      const keys = Object.keys(kept);
      say(keys.length > 0 && keys.every((k) => /kapitel1/.test(k)), `saves lie under their own name (${keys.join(', ')})`);
      quiet(s);
    } finally { await s.close(); }
    const again = await openPilot({ file, viewport: SMALL, mobile: true, timeout: 240000, storage: kept });
    try {
      say(await until(again, "[...document.querySelectorAll('#ui .gp-title .gp-button')].some((b) => !b.hidden && b.textContent.trim() === 'Fortsetzen')", 8000), 'the next visit offers "Fortsetzen"');
      say(await press(again, 'Fortsetzen') && await until(again, "!G.game.loading && G.chapter && G.player", 120000), 'and goes on');
      say(!(await again.page.evaluate(() => document.querySelector('#ui .k1-ultra'))), 'without asking about ultra a second time');
      quiet(again);
    } finally { await again.close(); }
  },
  play1: () => playing(...C.play[0], 420), play2: () => playing(...C.play[1], 420), play3: () => playing(...C.play[2], 420), play4: () => playing(...C.play[3], 420),
  async defeat() {
    const s = await open({ hero, beat: C.defeat });
    try {
      const trail = [];
      for (let i = 0; i < 3; i++) {
        await s.page.evaluate(async () => { const P = window.__pilot; P.skip(); await P.step(1 / 30, 30); for (let k = 0; k < 300 && P.pilot.cast.pending; k++) { await P.step(1 / 30, 1); await new Promise((r) => setTimeout(r, 100)); } P.follow(); }); trail.push(await s.page.evaluate(mem));
        await s.page.evaluate(async () => { const { G, step } = window.__pilot; for (let k = 0; k < 60 && G.state !== 'dead'; k++) { G.player.deathless = false; G.player.iframes = 0; G.player.takeDamage?.({ amount: 1e6, type: 'physical' }); await step(1 / 30, 15); } });
        say(await until(s, "document.querySelector('#ui .gp-over')", 20000), `defeat ${i + 1}: the screen comes`);
        const t = Date.now();
        await s.page.evaluate(() => document.querySelector('#ui .gp-over .gp-button--primary').click());
        say(await until(s, "!document.querySelector('#ui .gp-over') && !G.game.loading && G.player?.alive && G.state !== 'dead'", 90000), `back at the checkpoint after ${((Date.now() - t) / 1000).toFixed(1)} s (software rendering)`);
      }
      const last = await s.page.evaluate(mem);
      say(same(trail[1], last), `nothing left behind: ${text(trail[1])} → ${text(last)}`);
      const a = await s.page.evaluate(() => window.__pilot.audit());
      say(!Object.keys(a.old).length, 'no old thing after the way back'); quiet(s);
    } finally { await s.close(); }
  },
  async again() {
    const s = await open({ hero, beat: C.again });
    try {
      const trail = [], end = async () => { const r = await s.page.evaluate(play, { to: 999, limit: 240 }); say(!!r.end, `closing screen after ${r.seconds} s${r.late ? ` (${r.late})` : ''}`); return s.page.evaluate(mem); };
      trail.push(await end());
      const note = await s.page.evaluate(() => document.querySelector('.k1-end__note')?.textContent ?? '');
      say(Number(args.chapter) === CHAPTERS.length ? /noch nicht umgestellt/.test(note) : /gespeichert/.test(note), `the closing screen says how it goes on: „${note}“`);
      for (const label of ['Noch einmal', 'Noch einmal']) {
        say(await press(s, label) && await until(s, `!document.querySelector('.k1-end') && !G.game.loading && G.script.running && G.script.beatIndex < ${C.early}`, 120000), `"${label}": the chapter begins anew`);
        await s.page.evaluate((n) => window.__pilot.jump(n), C.again); trail.push(await end());
      }
      say(same(trail[1], trail[2]), `two runs, same memory: ${trail.map(text).join(' → ')}`);
      say(await press(s, 'Anderer Held') && await until(s, "document.querySelector('#ui .gp-select')", 9000), '"Anderer Held" leads to the choice'); quiet(s);
    } finally { await s.close(); }
  },
  /** From the end of the chapter before (--chapter 3: of chapter 2) over the camp into this one, back and here again: the journey goes on, nothing of the other land stays behind. */
  async travel() {
    const N = Math.max(2, Number(args.chapter) || 2), s = await open({ hero, beat: { 2: 104, 3: 81, 4: 82, 5: 120 }[N], chapter: N - 1 }), G = (js) => s.page.evaluate(`(() => { const G = window.__pilot.G; return ${js}; })()`), trail = [];
    const settle = () => s.page.evaluate(async () => { const P = window.__pilot; P.skip(); await P.everybody(); await P.step(1 / 30, 30); P.follow(); P.draw(2); });
    try {
      await settle(); trail.push(await s.page.evaluate(mem));
      const r = await s.page.evaluate(play, { to: 999, limit: 240 }); say(!!r.end, `chapter ${N - 1} ends after ${r.seconds} s`);
      const level = await G('G.profile.level');
      say(await press(s, `Weiter: Kapitel ${N}`) && await until(s, "document.querySelector('#ui .gp-camp') || /camp/.test(G.state)", 60000), 'the way on leads to the camp');
      say(await s.page.evaluate(() => { const b = [...document.querySelectorAll('#ui button')].filter((x) => x.offsetParent && /Weiterreisen|Aufbrechen|Weiter/.test(x.textContent)).pop(); b?.click(); return !!b; }) && await until(s, "!G.game.loading && G.chapter?.id === 'ch0" + N + "' && G.script.running", 150000), `and from there into chapter ${N}`);
      say(await G(`G.profile.chapterIndex === ${N - 1} && G.profile.completed.includes(${N - 2}) && !G.profile.flags.finished`) && (await G('G.profile.level')) >= level, `the hero is the same, level ${level}`);
      await settle(); const a = await s.page.evaluate(() => window.__pilot.audit()); say(!Object.keys(a.old).length, `no old thing${Object.keys(a.old).length ? `: ${JSON.stringify(a.old).slice(0, 300)}` : ''}`); trail.push(await s.page.evaluate(mem));
      for (const n of [N - 2, N - 1, N - 2, N - 1]) { await s.page.evaluate(async (n) => { const P = window.__pilot; await P.G.game.playChapter(n); }, n); await settle(); trail.push(await s.page.evaluate(mem)); }        // what stays once is kept for later; what stays every time is lost
      say(trail[5].t <= trail[3].t + 3 && trail[5].g <= trail[3].g + 6 && Math.abs(trail[5].objects - trail[3].objects) < 60, `there and back leaves nothing behind: ${trail.map(text).join(' → ')}`); quiet(s);
    } finally { await s.close(); }
  },
  async shots() {
    const s = await open({ hero, beat: C.shots });
    try {
      const beats = await s.page.evaluate(() => window.__pilot.beats), [k, n] = String(args.slice ?? '1/1').split('/').map(Number), mine = beats.filter((_, i) => i % n === k - 1), rows = [];
      for (const b of mine) for (let i = 0; i < b.shots; i++) {
        const r = await s.page.evaluate(async ([n, i, t]) => { const P = window.__pilot; if (!(await P.freeze(n, i, t))) return null; P.pilot.post.cut(); const f = P.draw(1, 0), s = P.draw(1), a = P.audit(), w = P.pilot.director.state.target; return { calls: s.calls, tris: s.triangles, firstCalls: f.calls, firstTris: f.triangles, ...a, who: w?.npcId ?? w?.classId ?? w?.typeId ?? (w ? 'milo' : '-') }; }, [b.beat, i, Math.min(1.2, (b.seconds[i] ?? 3) * 0.5)]);
        if (!r) { say(false, `cutscene ${b.beat}, shot ${i}: never comes`); continue; }
        rows.push(r); const at = `cutscene ${b.beat}.${i}`;
        if (args.verbose) console.log(`      ${at}: ${r.calls} calls, ${Math.round(r.tris / 1e3)}k, sharp on ${r.who}`);
        if (r.calls > LIMIT.calls || r.tris > LIMIT.triangles) say(false, `${at}: ${r.calls} draw calls, ${Math.round(r.tris / 1e3)}k triangles`);
        if (Object.keys(r.old).length) say(false, `${at}: old things ${JSON.stringify(r.old).slice(0, 300)}`);
        if (r.naked.length) soft(false, `${at}: without body: ${r.naked.join(', ')}`);
        if (r.wrong.length) say(false, `${at}: ${r.wrong.join(', ')}`);
      }
      say(rows.length > 0, `${rows.length} shots in ${mine.length} cutscenes: at most ${Math.max(...rows.map((r) => r.calls))} draw calls (${LIMIT.calls}), ${Math.round(Math.max(...rows.map((r) => r.tris)) / 1e3)}k triangles (${LIMIT.triangles / 1e3}k)`);
      { const c = Math.max(...rows.map((r) => r.firstCalls)), t = Math.max(...rows.map((r) => r.firstTris)); say(c <= LIMIT.calls * 1.1 && t <= LIMIT.triangles * 1.1, `the very first picture after a cut (every shadow map anew): at most ${c} draw calls, ${Math.round(t / 1e3)}k triangles (a tenth more than the budget is allowed for one picture)`); }
      quiet(s);
    } finally { await s.close(); }
  },
  async places() {
    const s = await open({ hero, beat: C.look });
    try {
      const rows = await s.page.evaluate(async (places) => {
        const P = window.__pilot, { G } = P, out = [];
        for (const n of places) for (const turn of [0, Math.PI]) {
          P.hush(); P.go(n); const yaw = G.player.yaw + turn; G.cam.yaw = yaw; await P.step(1 / 30, 8); P.skip(); G.cam.yaw = yaw; G.game.frame(1 / 30, false); P.draw(1, 1);
          let calls = 0, tris = 0; for (let i = 0; i < 2; i++) { const s = P.draw(1, 0); calls = Math.max(calls, s.calls); tris = Math.max(tris, s.triangles); }
          out.push({ n, turn: turn ? 1 : 0, calls, tris, ...P.audit(), mood: P.pilot.mood.name });
        }
        return out;
      }, PLACES);
      console.log(`      ${rows.map((r) => `${r.n}${r.turn ? '↓' : '↑'} ${r.calls}/${Math.round(r.tris / 1e3)}k ${r.mood}`).join(' · ')}`);
      const over = rows.filter((r) => r.calls > LIMIT.calls || r.tris > LIMIT.triangles), old = rows.filter((r) => Object.keys(r.old).length), naked = only(rows.flatMap((r) => r.naked));
      say(!over.length, `budgets at ${PLACES.length} places: at most ${Math.max(...rows.map((r) => r.calls))} draw calls (${LIMIT.calls}), ${Math.round(Math.max(...rows.map((r) => r.tris)) / 1e3)}k triangles (${LIMIT.triangles / 1e3}k)${over.length ? `, too much: ${over.map((r) => r.n).join(', ')}` : ''}`);
      say(!old.length, `no old thing is drawn${old.length ? `: ${old.slice(0, 3).map((r) => `${r.n} ${JSON.stringify(r.old).slice(0, 400)}`).join(' | ')}` : ''}`);
      soft(!naked.length, `everybody has a realistic body${naked.length ? `, except ${naked.join(', ')}` : ''}`);
      const wrong = only(rows.flatMap((r) => r.wrong)); say(!wrong.length, `everybody is to be seen and stands on the ground${wrong.length ? `, except ${wrong.slice(0, 6).join(' | ')}` : ''}`); quiet(s);
    } finally { await s.close(); }
  },
  async memory() {
    const s = await open({ hero, beat: 0 }, { route: GPU_LEDGER });
    try {
      const trail = [];
      const at = async (beat, who = '') => {
        await s.page.evaluate(async ([n, who]) => { const P = window.__pilot; if (n) await (who ? P.jump(n, who) : P.jump(n)); await P.everybody(); await P.step(1 / 30, 20); P.draw(1); }, [beat, who]);
        const r = await s.page.evaluate(() => { const P = window.__pilot, T = P.pilot.post.targets, st = P.G.renderer.stats; let px = 0; for (const k in T) if (T[k]?.width && /^(scene|laid|a|b|farB?|ao2?|haze2?|d\d|u\d|lens)$/.test(k)) px += T[k].width * T[k].height * ({ scene: 20, far: 4, farB: 4, ao: 4, ao2: 4 }[k] ?? 8); const top = window.__gpu.peak; window.__gpu.peak = 0; return { top, all: window.__gpu.bytes, px, area: st.width * st.height, files: P.loadedBytes().loaded, bodies: P.bodyStats().templates.map((t) => t.id), buffers: window.__gpu.buffers ?? 0 }; });
        const phone = r.all + r.px * (1688 * 780 / r.area - 1);
        trail.push([who ? `${beat} (${who})` : beat, phone, r.files, r.bodies, phone - r.all + r.top, r.buffers]);
      };
      for (const beat of C.memory) await at(beat);
      // another hero, and a journey that is taken up in the middle: whoever played before must have made room first
      const next = hero === 'dwarf' ? 'elf' : 'dwarf'; await at(C.change, next); await at(C.change, hero);
      const most = Math.max(...trail.map((t) => t[1])), peak = Math.max(...trail.map((t) => t[4]));
      say(most <= LIMIT.bytes, `textures and targets on a phone (1688 × 780), tier "${quality}": at most ${Math.round(most / 1e6)} MB (${LIMIT.bytes / 1e6})`);
      say(peak <= LIMIT.bytes * 1.1, `highest moment behind a curtain: ${Math.round(peak / 1e6)} MB (a tenth more than the budget)`);
      for (const t of trail) console.log(`      step ${t[0]}: ${Math.round(t[1] / 1e6)} MB, ${(t[2] / 1e6).toFixed(1)} MB downloaded, highest moment on the way there ${Math.round(t[4] / 1e6)} MB, models ${Math.round(t[5] / 1e6)} MB more, bodies ${t[3].join(' ')}`);
      if (args.verbose) console.log(await s.page.evaluate(() => { const by = new Map(); for (const [n, l] of window.__gpu.live.values()) { const e = by.get(l) ?? [0, 0]; e[0] += n; e[1]++; by.set(l, e); } return [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 26).map(([l, [n, c]]) => `      ${(n / 1e6).toFixed(1).padStart(6)} MB  ${c} × ${l}`).join('\n'); }), `\n${s.infos.slice(0, 40).join('\n')}`);
      quiet(s);
    } finally { await s.close(); }
  },
  async squeeze() {
    // `spoil`: what a bad driver could do to a packed picture, from the n-th step on that is handed over
    const spoiled = ([kind, from]) => {
      const G2 = WebGL2RenderingContext.prototype; let n = 0; window.__spoiled = 0;
      for (const name of ['compressedTexSubImage2D', 'compressedTexSubImage3D']) {
        const old = G2[name];
        G2[name] = function (...a) {
          if (n++ >= from) { window.__spoiled++; const b = a[a.length - 1] = a[a.length - 1].slice(); if (kind === 'black') b.fill(0); else if (kind === 'colour') for (let i = 0; i < b.length; i += 16) { b[i + 3] ^= 0x60; b[i + 5] ^= 0x18; } else if (kind === 'steps' && a[1] > 1) b.fill(0); }
          return old.apply(this, a);
        };
      }
    };
    const look = async (query, init) => {
      const s = await open({ hero, beat: C.squeeze[0], ...query }, { route: async (c) => { if (init) await c.addInitScript(spoiled, init); } });
      try {
        const r = await s.page.evaluate(async (place) => { const P = window.__pilot, { G } = P; P.hush(); P.go(place); await P.everybody(); await P.step(1 / 30, 30); for (let i = 0; i < 400 && P.pilot.press.stats?.busy; i++) await new Promise((r) => setTimeout(r, 20)); P.draw(3); const q = P.pilot.press.stats; return { q: q && { ready: q.ready, worst: q.worst, count: q.count, refused: q.refused, saved: Math.round(q.saved / 1e6) }, err: G.renderer.three.getContext().getError(), spoiled: window.__spoiled }; }, C.squeeze[1]);
        const shot = await s.page.screenshot({ timeout: 90000 }); quiet(s); if (args.verbose) console.log(s.infos.map((x) => `      ${x}`).join('\n'));
        return { ...r, shot: shot.toString('base64') };
      } finally { await s.close(); }
    };
    const apart = async (a, b) => { const s = await openPilot({ file: 'styles.css', wait: false, viewport: { width: 200, height: 100 } }); try { return await s.page.evaluate(async ([a, b]) => { const px = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }; const p = await px(a), q = await px(b); let n = 0; for (let i = 0; i < p.length; i++) n += Math.abs(p[i] - q[i]); return n / p.length; }, [a, b]); } finally { await s.close(); } };
    const plain = await look({ squeeze: 0 }), packed = await look({});
    say(plain.q === null || !plain.q?.count, 'squeeze=0 leaves everything as it is');
    say(packed.q?.ready && packed.q.count > 20 && !packed.err, `${packed.q?.count} pictures packed, ${packed.q?.saved} MB saved, ${packed.q?.refused} left as they are; largest differences found: mean ${packed.q?.worst.mean.toFixed(1)}, shift of a channel ${packed.q?.worst.shift.toFixed(2)}, points far off ${(100 * packed.q?.worst.share).toFixed(2)} %`);
    const keep = (shot, name) => { fs.mkdirSync(args.out, { recursive: true }); fs.writeFileSync(`${args.out}/squeeze-${name}.png`, Buffer.from(shot, 'base64')); };
    if (args.out) { keep(plain.shot, 'plain'); keep(packed.shot, 'packed'); }
    const d = await apart(plain.shot, packed.shot); say(d < 4, `the finished picture differs by ${d.toFixed(2)} of 255 on average (ash and wind move)`);
    for (const [kind, from, text] of [['black', 0, 'shows nothing'], ['colour', 0, 'shows wrong colours'], ['steps', 0, 'spoils the small steps'], ['colour', 300, 'begins to fail later']]) {
      const r = await look({}, [kind, from]), e = await apart(plain.shot, r.shot); if (args.out) keep(r.shot, `${kind}${from}`);
      say(r.spoiled > 0 && !r.q.ready && e < 4 && (from || !r.q.count), `a chip that ${text}: ${r.q.count} packed, then left alone (${r.spoiled} spoiled parts, none shown: ${e.toFixed(2)} apart)`);
    }
  },
  /** As a new phone sees it: no hooks, the pack of small pictures, the real names of the saves. Best run in the copy of publish.mjs. */
  async player() {
    const w = await openPilot({ file: args.index ? 'index.html' : file, viewport: MOBILE, mobile: true, wait: false, query: { hooks: '' } }), p = w.page, tap = (label) => p.evaluate((label) => { const b = [...document.querySelectorAll('#ui button, #pilot button')].filter((x) => x.offsetParent && x.textContent.trim().startsWith(label)).pop(); b?.click(); return !!b; }, label);
    const wait = async (js, limit = 120000) => { for (const end = Date.now() + limit; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) if (await p.evaluate(js).catch(() => false)) return true; return false; };          // no waitForFunction: it needs eval, which the page forbids
    try {
      say(await wait("document.querySelector('#ui .gp-title')?.offsetParent", 330000), 'the title comes');
      say(await p.evaluate(() => !window.__pilot), 'no hooks on this page');
      await p.waitForTimeout(800); say(await tap('Neues Spiel') && await wait("document.querySelectorAll('#ui .gp-select .gp-class').length === 3", 20000), 'the choice shows three heroes');
      await p.evaluate(() => document.querySelectorAll('#ui .gp-select .gp-class')[2].click()); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('#ui .gp-select .gp-button--primary')].pop()?.click());
      await wait("[...document.querySelectorAll('#ui button')].some((b) => b.offsetParent && b.textContent.trim() === 'Verstanden')", 20000); say(await tap('Verstanden'), 'the page explains how to play');
      say(await wait("document.querySelector('#ui .k1-ultra')", 20000) && await tap('Bei „Hoch“'), 'the question about ultra comes, "Hoch" stays');
      say(await wait("document.querySelector('#ui')?.dataset.state === 'cutscene'"), 'the first scene begins');
      const before = [...w.server.asked];
const { PACK } = await import('../src/pack.js'), small = before.filter(([f]) => /world\/[gsr]\d+_[dn]\.(webp|jpg)$/.test(f)), one = before.some(([f, n]) => f.endsWith('layers.pack') && n > 0);
      if (PACK) say(one && !small.length, 'the small pictures come in one file'); else say(!one && small.length >= 50 && small.every(([, n]) => n > 0), `the small pictures come one by one, ${small.length} of them`);
      for (let i = 0; i < 12 && await p.evaluate(() => document.querySelector('#ui')?.dataset.state !== 'playing'); i++) { await p.keyboard.press('Escape'); await tap('Überspringen'); await p.waitForTimeout(1500); }
      say(await wait("document.querySelector('#ui')?.dataset.state === 'playing'", 60000), 'then somebody plays');
      await p.waitForTimeout(3000);
      const keys = await p.evaluate(() => Object.keys(localStorage));
      say(keys.length > 0 && keys.every((k) => /kapitel1\b/.test(k) && !/kapitel1\.test/.test(k)), `saves lie under the real name: ${keys.join(', ')}`);
      const lost = [...w.server.asked].filter(([f, n]) => n < 0 && f !== 'favicon.ico').map(([f]) => f);
      say(!lost.length, `every file is there${lost.length ? `, except ${lost.slice(0, 6).join(', ')}` : ''} (${[...w.server.asked].length} files, ${([...w.server.asked].reduce((n, [, b]) => n + Math.max(0, b), 0) / 1e6).toFixed(1)} MB)`);
      quiet(w);
    } finally { await w.close(); }
  },
  async broken() {
    const told = (s) => s.page.evaluate(() => document.querySelector('#pilot .k1-note.is-on, #ui .k1-retry')?.textContent ?? '');
    let once = 0;
    const s = await open({ hero, beat: 0 }, { route: (c) => c.route('**/assets/milo.glb', (r) => (once++ ? r.continue() : r.abort())) });
    try { say(await s.page.evaluate(() => !!window.__pilot.G.halfling.visual.real?.active), `Milo's file fails once: asked for ${once} times, he is there`); } finally { await s.close(); }
    // the world is missing at the start: the page waits for a finger and tries again
    let cut = true;
    const w = await openPilot({ file, viewport: SMALL, mobile: true, wait: false, query: { quality, hero, beat: 0 }, route: (c) => c.route('**/assets/world/world.glb', (r) => (cut ? r.abort() : r.continue())) });
    try {
      await w.page.waitForFunction(() => document.getElementById('boot')?.className === 'is-note', null, { timeout: 90000 });
      const [line, label] = await w.page.evaluate(() => [document.getElementById('boot-text').textContent, [...document.querySelectorAll('#boot button')].find((b) => !b.hidden)?.textContent]);
      say(/Verbindung/.test(line) && /Nochmal/.test(label ?? ''), `the world is missing: „${line}“ [${label}]`);
      cut = false; await w.page.evaluate(() => [...document.querySelectorAll('#boot button')].find((b) => !b.hidden).click());
      await w.page.waitForFunction(() => window.__pilot?.pilot.ready, null, { timeout: 200000 });
      say(true, 'the second try brings the chapter');
    } finally { await w.close(); }
    // somebody who is needed later cannot be fetched for a while
    let gone = true;
    const l = await open({ hero, beat: 5, strict: 1 }, { route: (c) => c.route('**/assets/wicht.glb', (r) => (gone ? r.abort() : r.continue())) });
    try {
      await until(l, "P.pilot.cast.pending && document.querySelector('#pilot .k1-note.is-on')", 25000);
      say(/Verbindung/.test(await told(l)), `a file fails while playing: „${await told(l)}“`);
      gone = false; say(await until(l, "P.bodyStats().templates.some((t) => t.id === 'wicht')", 60000), 'and is here as soon as the connection is back');
    } finally { await l.close(); }
    // the line breaks off twice in the middle of the biggest file and stands still once: only the rest is fetched again
    const big = 'pilot/assets/world/world.glb';
    const r = await open({ hero, beat: 0 }, { route: async (c, server) => { server.breaks.set(big, [0.4, 0.5]); server.breaks.set('pilot/assets/milo.glb', [-0.3]); } });
    try {
      const at = r.server.ranges.filter((x) => x[0] === big).map((x) => Math.round(x[1] / 1e5) / 10), milo = r.server.ranges.some((x) => x[0] === 'pilot/assets/milo.glb');
      say(at.length === 2 && at[1] > at[0] && await r.page.evaluate(() => window.__pilot.G.level.isReal === true || !!window.__pilot.pilot.world), `the line breaks twice: goes on at ${at.join(' and ')} MB`);
      say(milo && await r.page.evaluate(() => !!window.__pilot.G.halfling.visual.real?.active), 'and a line that stands still is given up and taken anew'); r.errors.splice(0, r.errors.length, ...r.errors.filter((e) => !/ERR_CONTENT_LENGTH_MISMATCH|ERR_INCOMPLETE/.test(e))); quiet(r);
    } finally { await r.close(); }
  },
  /** The page goes to the background and comes back; the device takes the graphics away, with the page before one's eyes and behind. */
  async away() {
    const s = await open({ hero, beat: C.away }), p = s.page, G = (js) => p.evaluate(`(() => { const P = window.__pilot, G = P.G; return ${js}; })()`);
    const hide = (on) => p.evaluate((on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    const lose = async () => { await p.evaluate(() => { const gl = window.__pilot.G.renderer.three.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context') ?? window.__lose; window.__lose.loseContext(); }); await p.waitForTimeout(600); };
    const box = () => p.evaluate(() => { const b = document.getElementById('boot'); return { on: !b.hidden, text: document.getElementById('boot-text').textContent, button: [...b.querySelectorAll('button')].some((x) => !x.hidden && x.getClientRects().length) }; });
    try {
      await p.evaluate(async () => { const P = window.__pilot; P.G.game.autoPause = true; P.skip(); await P.step(1 / 30, 30); P.follow(); P.G.game.manual = false; }); await until(s, "G.state === 'playing'", 20000);
      await hide(true); say(await G("G.state === 'paused'"), 'in the background the game rests');
      const t0 = await G('G.time'); await p.waitForTimeout(2500); await hide(false); await p.waitForTimeout(400);
      say(await G("G.state === 'paused'") && (await G('G.time')) - t0 < 0.3, 'and waits for the finger on the way back, no time has passed');
      say(await press(s, 'Weiter') && await until(s, "G.state === 'playing'", 8000), '"Weiter" goes on');
      await lose(); const lost = await box(); say(lost.on && /wiederhergestellt/.test(lost.text) && await G("G.state === 'paused'"), `the graphics are gone: „${lost.text}“`);
      await p.evaluate(() => window.__lose.restoreContext()); await p.waitForTimeout(2500);
      const back = await box(); say(back.on && back.button && /gesichert/.test(back.text), `they come back: „${back.text}“, with a button`);
      say(await p.evaluate(() => { let n = 0; for (let i = 0; i < localStorage.length; i++) if (/kapitel1/.test(localStorage.key(i))) n++; return n > 0; }), 'the save is kept');
      const errors = s.errors.filter((x) => !/context|CONTEXT/.test(x)); say(!errors.length, `no errors${errors.length ? `: ${errors.slice(0, 3).join(' | ').slice(0, 700)}` : ''}`);
    } finally { await s.close(); }
  },
};

if (args.list || !PARTS[args.part]) { console.log(Object.keys(PARTS).join('\n')); process.exit(args.list ? 0 : 2); }
const t0 = Date.now();
try { await PARTS[args.part](); } catch (err) { say(false, `stopped: ${err.stack?.slice(0, 1500)}`); }
console.log(`${args.part}: ${bad ? `${bad} failed` : 'all good'} (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(bad ? 1 : 0);
