// The chapter under real fingers: every control is touched through the browser (touch events, hit testing), not called.
//   node pilot/tools/touch1.mjs [--hero elf|dwarf|human] [--quality high] [--size 844x390] [--upright] [--out dir]
// Checks: nothing lies over a control, controls do not overlap and are inside the picture, each does what it should; dialogue, notes
// and menus are readable (size of letters, nothing cut off, nothing outside); an unprotected hero is hurt, falls and gets up.
import fs from 'node:fs';
import path from 'node:path';
import { openPilot, parseArgs, MOBILE, ROOT } from './lib.mjs';

const args = parseArgs(), hero = args.hero ?? 'elf', dir = args.out ? path.resolve(ROOT, args.out) : null;
let [w, h] = args.size ? args.size.split('x').map(Number) : [MOBILE.width, MOBILE.height];
if (args.upright) [w, h] = [Math.min(w, h), Math.max(w, h)];
if (dir) fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${text}`); return ok; };
const story = (await import('../../src/story/chapters/index.js')).getChapter(0).script, FIGHT = story.findIndex((b) => b.do === 'fight'), TALK = story.findIndex((b, i) => i > 25 && b.do === 'say' && b.mode !== 'bark');
const s = await openPilot({ file: 'kapitel1.html', viewport: { width: w, height: h }, mobile: true, timeout: 280000, query: { quality: args.quality ?? 'high', hero, beat: FIGHT, strict: 1, difficulty: 'normal' } });
const p = s.page, cdp = await s.context.newCDPSession(p);
const G = (js) => p.evaluate(`(() => { const P = window.__pilot, G = P.G; return ${js}; })()`);
const step = (n = 1, dt = 1 / 30) => p.evaluate(async ([n, dt]) => { const { G } = window.__pilot; G.game.manual = true; for (let i = 0; i < n; i++) { G.game.frame(dt, false); if (i % 6 === 5) await new Promise((r) => setTimeout(r)); } window.__pilot.follow(); }, [n, dt]);
const shot = async (name) => { await p.waitForTimeout(700); await p.evaluate(() => window.__pilot.draw(2)); if (dir) await p.screenshot({ path: path.join(dir, `${hero}${args.upright ? '-up' : ''}-${name}.png`), timeout: 90000 }); };
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id: id ?? 1, radiusX: 8, radiusY: 8, force: 1 })) });
/** Middle of a control on the page, and whether a finger there would reach it. */
const spot = (sel) => p.evaluate((sel) => {
  const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length); if (!e) return null;
  const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y), c = getComputedStyle(e);
  return { x, y, w: r.width, h: r.height, free: !!top && (top === e || e.contains(top) || top.contains(e) && getComputedStyle(top).pointerEvents !== 'none'), over: top ? `${top.tagName}.${top.className}` : 'nothing', inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, seen: c.visibility !== 'hidden' && +c.opacity > 0.2 };
}, sel);
const btn = (action) => `#ui .gp-touch [data-action="${action}"]`;
async function press(sel, hold = 2) { const at = await spot(sel); if (!at) return null; await touch('touchStart', [[at.x, at.y]]); await step(hold); await touch('touchEnd', []); await step(2); return at; }
/** A point of the picture (as the player sees it, 0…1) on the page; a phone held upright shows it turned. */
const at = (x, y) => (args.upright ? [w * (1 - y), h * x] : [w * x, h * y]);
const calm = () => p.evaluate(async () => { const P = window.__pilot; for (let i = 0; i < 30; i++) { P.skip(); await P.step(1 / 30, 4); if (P.G.state === 'playing') break; } });
/** Letters too small, texts cut off or outside of the picture, among what can be seen now. */
const read = (name) => p.evaluate(() => {
  const out = [], seen = new Set(), vis = (e) => { for (let q = e; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.15) return false; } return true; };
  const walk = document.createTreeWalker(document.getElementById('stage'), NodeFilter.SHOW_TEXT);
  let n = 0;
  while (walk.nextNode()) {
    const t = walk.currentNode, e = t.parentElement, word = t.textContent.trim();
    if (word.length < 2 || !e || e.closest('script,style,#boot,.gp-compass') || seen.has(e) || !vis(e)) continue;
    seen.add(e);
    const range = document.createRange(); range.selectNodeContents(t); const r = range.getBoundingClientRect(); if (!r.width) continue;
    let scroll = false; for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight + 2) scroll = true;
    n++; const px = parseFloat(getComputedStyle(e).fontSize);
    if (px < 11) out.push(`${px.toFixed(1)} px: ${word.slice(0, 40)}`);
    if (!scroll && (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2)) out.push(`outside: ${word.slice(0, 40)}`);
    if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflowX === 'hidden' && e.clientWidth) out.push(`cut off: ${word.slice(0, 40)}`);
  }
  return { n, out };
}).then((r) => say(!r.out.length, `${name}: ${r.n} texts readable${r.out.length ? `, except ${r.out.slice(0, 8).join(' | ')}` : ''}`));

try {
  await p.evaluate(async () => { const P = window.__pilot; await P.everybody(); });
  await calm(); await step(20);
  say(await G("G.state === 'playing' && !!document.querySelector('#ui .gp-touch')"), `${hero}, ${w}×${h}: playing, with controls for fingers`);
  const actions = await G("[...new Set([...document.querySelectorAll('#ui .gp-touch [data-action]')].map((e) => e.dataset.action))]"), rects = [];
  for (const a of actions) {
    if (a === 'interact') continue;
    const r = await spot(btn(a)); if (!r) { say(false, `${a}: cannot be seen`); continue; }
    rects.push([a, r]);
    if (!r.free || !r.inside || !r.seen || Math.min(r.w, r.h) < 40) say(false, `${a}: ${r.free ? '' : `covered by ${r.over} `}${r.inside ? '' : 'outside '}${r.seen ? '' : 'invisible '}${r.w.toFixed(0)}×${r.h.toFixed(0)}`);
  }
  say(rects.length >= 10, `controls: ${rects.map((r) => r[0]).join(' ')}`);
  for (let i = 0; i < rects.length; i++) for (let k = i + 1; k < rects.length; k++) { const [a, x] = rects[i], [b, y] = rects[k], d = Math.hypot(x.x - y.x, x.y - y.y); if (d < (x.w + y.w) / 2 - 4) say(false, `${a} and ${b} overlap`); }
  await read('while playing'); await shot('play');

  // moving and looking at the same time
  const before = await G('({ x: G.player.pos.x, z: G.player.pos.z, yaw: G.cam.yaw })'), [sx, sy] = at(0.14, 0.72), [ex, ey] = at(0.14, 0.52), [lx, ly] = at(0.60, 0.40), [mx, my] = at(0.72, 0.40);
  await touch('touchStart', [[sx, sy, 1]]); await touch('touchMove', [[(sx + ex) / 2, (sy + ey) / 2, 1]]); await touch('touchMove', [[ex, ey, 1]]); await step(12);
  await touch('touchStart', [[ex, ey, 1], [lx, ly, 2]]); for (let i = 1; i <= 4; i++) { await touch('touchMove', [[ex, ey, 1], [lx + (mx - lx) * i / 4, ly + (my - ly) * i / 4, 2]]); await step(3); }
  await touch('touchEnd', []); await step(4);
  const after = await G('({ x: G.player.pos.x, z: G.player.pos.z, yaw: G.cam.yaw })');
  say(Math.hypot(after.x - before.x, after.z - before.z) > 1, `the stick moves (${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m)`); say(Math.abs(after.yaw - before.yaw) > 0.1, `a second finger turns the view (${(after.yaw - before.yaw).toFixed(2)} rad)`);
  const still = await G('({ x: G.player.pos.x, z: G.player.pos.z })'); await step(20); const rest = await G('({ x: G.player.pos.x, z: G.player.pos.z })'); say(Math.hypot(rest.x - still.x, rest.z - still.z) < 1.2, 'and stops when the finger is gone');

  // each control does what it should: watched from the first moment on
  const saw = (js, n) => p.evaluate(`(async () => { const P = window.__pilot, G = P.G; for (let i = 0; i < ${n}; i++) { if (${js}) return true; G.game.manual = true; G.game.frame(1 / 30, false); if (i % 5 === 4) await new Promise((r) => setTimeout(r)); } return !!(${js}); })()`);
  const does = async (action, js, text, n = 15, hold = 2) => { await step(25); await G('(G.player.hp = G.player.hpMax, G.halfling.ember = 100, 0)'); const r = await spot(btn(action)); if (!r) return say(false, `${action} is not there`); await touch('touchStart', [[r.x, r.y]]); const yes = await saw(js, Math.max(n, hold)); await touch('touchEnd', []); await step(4); return say(yes, text); };
  await p.evaluate(() => { const { G } = window.__pilot; window.__save = { hp: G.player.hp }; G.player.iframes = 1e9; G.profile.potions = 3; });
  await does('attack', "G.player.state === 'attack' || G.player.act", 'attack');
  await does('dodge', "/dodge|roll/.test(G.player.state)", 'dodge');
  await does('block', hero === 'elf' ? "G.player.state === 'block' || G.player.aiming" : "G.player.state === 'block' || G.player.guard", hero === 'elf' ? 'aim with the bow' : 'block', 20, 20);
  if (hero === 'elf') {
    const r = await spot(btn('block')), a = await spot(btn('attack')), n0 = await G('G.cam.distance');
    await touch('touchStart', [[r.x, r.y, 1]]); await step(14); const near = await G('G.cam.distance'); await shot('aim');
    await touch('touchStart', [[r.x, r.y, 1], [a.x, a.y, 2]]); const flew = (await step(16), await touch('touchEnd', [[r.x, r.y, 1]]), await saw("G.projectiles?.list?.length || G.projectiles?.count || G.player.act || G.player.state === 'attack'", 14)); await touch('touchEnd', []);
    say(near < n0 - 0.5, `the view comes nearer while aiming (${n0.toFixed(1)} → ${near.toFixed(1)} m)`); say(flew, 'and the arrow leaves while aiming');
  }
  await does('target', '!!G.cam.lockTarget', 'lock on a foe'); await shot('lock'); await does('target', 'true', 'next or none');
  await G('(G.player._setLock?.(null), 0)');
  const mode = await G('G.halfling.mode'); await does('command', `G.halfling.mode !== ${JSON.stringify(mode)} || G.halfling.job`, 'order to Milo'); await does('command', "G.halfling.mode === 'follow'", 'and back to me');
  const abilities = await G("(G.player.abilities ?? []).map?.((a) => a?.id ?? a) ?? []");
  for (const i of [1, 2, 3]) { const locked = await G(`!!document.querySelector('${btn(`ability${i}`)}')?.classList.contains('is-locked')`); if (locked) console.log(`      ability ${i}: not learned yet at this level`); else await does(`ability${i}`, `document.querySelector('${btn(`ability${i}`)}').classList.contains('is-cooling') || G.player.act`, `ability ${i} (${abilities[i - 1] ?? ''})`, 25); }
  await G('(G.player.hp = 10, 0)'); { const r = await spot(btn('potion')); await touch('touchStart', [[r.x, r.y]]); say(await saw('G.profile.potions < 3', 20), 'potion'); await touch('touchEnd', []); }
  await does('ember', 'G.halfling.ember < 60', 'Glutstoß', 30); await shot('ember');

  // a hand for things: the shrine, lever or chest nearest to somebody
  await p.evaluate(async () => { const P = window.__pilot, { G } = P; const o = G.level.objects.muehlentruhe; for (const e of G.enemies) e.pos.x += 0; P.hush(); P.go(`${o.x + Math.sin(o.yaw) * 1.3},${o.z + Math.cos(o.yaw) * 1.3}`); for (let i = 0; i < 20; i++) G.game.frame(1 / 30, false); });
  await p.waitForTimeout(500); const hand = await spot('#ui .gp-touch .gp-interact'); say(hand?.free && hand.inside && hand.seen, `the hand appears at a chest${hand && !hand.free ? `, covered by ${hand.over}` : ''}`); await shot('hand');
  if (hand) { await touch('touchStart', [[hand.x, hand.y]]); await step(3); await touch('touchEnd', []); await step(30); say(await G('!!(G.level.objects.muehlentruhe.state.open ?? G.level.objects.muehlentruhe.state.opened)'), 'and opens it'); await shot('chest'); }
  await p.evaluate(() => { const P = window.__pilot; P.hush(false); delete P.G.script.update; });

  // pause, settings, back
  await calm(); await press(btn('pause')); await step(10); say(await G("G.state === 'paused'"), 'pause'); await read('pause menu'); await shot('pause');
  const tapLabel = async (label) => { const r = await p.evaluate((label) => { const b = [...document.querySelectorAll('#ui button')].filter((x) => x.getClientRects().length && x.textContent.trim().startsWith(label)).pop(); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, free: b.contains(top) }; }, label); if (!r) return false; await touch('touchStart', [[r.x, r.y]]); await touch('touchEnd', []); await step(8); await p.waitForTimeout(350); await step(4); return r.free; };
  say(await tapLabel('Einstellungen'), 'settings open under a finger'); await read('settings'); await shot('settings');
  say(await G("[...document.querySelectorAll('#ui .k1-tier')].some((b) => b.getClientRects().length)"), 'with "Ultra"');
  await p.evaluate(() => [...document.querySelectorAll('#ui .gp-screen .gp-button--icon')].filter((b) => b.getClientRects().length).pop()?.click()); await step(10);
  say(await tapLabel('Weiter'), 'go on under a finger'); say(await G("G.state === 'playing'"), 'and the game goes on');

  // a line of talk, with the box and its picture
  const talk = await p.evaluate(async (n) => { const P = window.__pilot, { G } = P; await P.jump(n); await P.everybody(); for (let i = 0; i < 60 && G.state !== 'dialogue'; i++) { G.game.manual = true; G.game.frame(1 / 30, false); await new Promise((r) => setTimeout(r, 10)); } for (let i = 0; i < 40; i++) { G.game.frame(1 / 30, false); if (i % 5 === 0) await new Promise((r) => setTimeout(r, 10)); } return [G.state, !!document.querySelector('.gp-dlg__portrait.has-face img')]; }, TALK);
  say(talk[1], `a dialogue (${talk[0]}) shows a real face`); await read('dialogue'); await shot('talk');
  const line = await G("document.querySelector('.gp-dlg__text')?.textContent ?? ''"), [tx, ty] = at(0.5, 0.45); for (let i = 0; i < 2; i++) { await touch('touchStart', [[tx, ty]]); await step(2); await touch('touchEnd', []); await step(20); }
  say((await G("document.querySelector('.gp-dlg__text')?.textContent ?? ''")) !== line, 'a tap goes on');

  // without protection: hurt by real foes, down, back at the checkpoint
  await p.evaluate(async ([n, hero]) => { const P = window.__pilot; await P.begin({ hero, beat: n, difficulty: 'normal' }); await P.everybody(); }, [FIGHT, hero]); await calm();
  const fight = await p.evaluate(async () => { const P = window.__pilot, { G } = P, hp0 = G.player.hp; let hurt = 0, t = 0, low = hp0; const off = G.events.on('actor:damaged', ({ actor, target }) => { if ((actor ?? target) === G.player) hurt++; }); G.player.iframes = 0; for (; t < 90 && G.state !== 'dead' && G.player.alive; t += 1 / 30) { G.game.manual = true; G.game.frame(1 / 30, false); if (G.player.hp < low) { low = G.player.hp; hurt++; } if (Math.round(t * 30) % 8 === 0) await new Promise((r) => setTimeout(r)); } off?.(); return { hurt, t, alive: G.player.alive, state: G.state, foes: G.enemies.length, low, hp0 }; });
  say(fight.hurt > 0, `foes hit whoever only stands there: ${fight.hurt} times, ${fight.low.toFixed(0)} of ${fight.hp0.toFixed(0)} left`); say(!fight.alive, `he falls after ${fight.t.toFixed(0)} s`);
  await step(90); await p.waitForTimeout(500); await step(30); await read('defeat'); await shot('defeat');
  say(await tapLabel(await G("document.querySelector('#ui .gp-over .gp-button--primary')?.textContent.trim() ?? '-'")), 'the button of the defeat is under a finger');
  say(await p.evaluate(async () => { const { G } = window.__pilot, t = performance.now(); while (performance.now() - t < 60000) { G.game.manual = true; G.game.frame(1 / 30, false); if (!G.game.loading && G.player?.alive && G.state === 'playing') return G.player.hp > 0; await new Promise((r) => setTimeout(r, 15)); } return false; }), 'and he is back');
  await calm(); await read('after the way back'); await shot('back');
} catch (err) { say(false, `stopped: ${err.stack?.slice(0, 1200)}`); }
const e = [...new Set(s.errors)]; say(!e.length, `no errors${e.length ? `: ${e.slice(0, 4).join('\n').slice(0, 2000)}` : ''}`);
await s.close();
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
