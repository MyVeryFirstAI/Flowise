// The page around the game: slow or broken loading, errors of foreign code, loss of the graphics context, a sound clock that
// stands still. node tools/dev-page.mjs
import { startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const srv = await startServer();
let passed = 0, failed = 0;
const check = (ok, text) => { if (ok) passed++; else failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const boot = (page) => page.evaluate(() => {
  const b = document.getElementById('boot');
  return { ready: b.hidden, error: b.className === 'is-error', note: b.className === 'is-note', text: document.getElementById('boot-text').textContent,
    button: !document.getElementById('boot-reload').hidden, count: document.getElementById('boot-count').textContent };
}).catch(() => null);

async function until(page, test, ms = 20000) {
  const end = Date.now() + ms;
  let st = null;
  while (Date.now() < end) { st = await boot(page); if (st && test(st)) return st; await wait(100); }
  return st;
}

async function visit(name, setup, run) {
  console.log(name);
  const s = await openBrowser({ mobile: true });
  try { await setup(s.page, s); await run(s.page, s); } catch (err) { check(false, `${name}: ${err.message.split('\n')[0]}`); } finally { await s.close(); }
}
const open = (page) => { page.goto(srv.base + 'index.html', { waitUntil: 'commit' }).catch(() => {}); };
/** The boot script's clock runs ten times faster, so its 20 s take two. */
const hurry = (page) => page.addInitScript(() => { const real = Date.now, t0 = real(); Date.now = () => t0 + (real() - t0) * 10; });

try {
  for (const [what, url] of [['a module', '**/src/world/water.js'], ['styles.css', '**/styles.css']]) {
    let release = null;
    await visit(`${what} does not answer`, async (page) => { await hurry(page); await page.route(url, (r) => { release = r; }); open(page); }, async (page) => {
      let st = await until(page, (x) => / von /.test(x.count), 6000);
      check(/^\d+ von \d+$/.test(st?.count ?? ''), `files are counted: ${st?.count}`);
      st = await until(page, (x) => x.button, 8000);
      check(st?.button && !st.error && /langsam/.test(st.text), `slow connection is named, with a way to reload: ${st?.text}`);
      await release?.continue();
      st = await until(page, (x) => x.ready, 30000);
      check(st?.ready, 'when the file arrives after all, the game starts');
    });
  }

  await visit('a missing module', async (page) => { await page.route('**/src/world/water.js', (r) => r.fulfill({ status: 404, body: '' })); open(page); }, async (page) => {
    const st = await until(page, (x) => x.error, 8000);
    check(st?.error && st.button, `is reported: ${st?.text}`);
  });

  await visit('errors of foreign code while loading', async (page) => {
    await page.addInitScript(() => {
      const fire = () => {
        window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
        window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.', filename: location.href }));
        window.dispatchEvent(new ErrorEvent('error', { message: 'x is undefined', filename: 'webview-inject://bridge.js' }));
        window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: new DOMException('no', 'NotAllowedError') }));
      };
      document.addEventListener('DOMContentLoaded', fire);
      setTimeout(fire, 30);
    });
    open(page);
  }, async (page) => {
    const st = await until(page, (x) => x.ready || x.error, 30000);
    check(st?.ready && !st.error, `do not stop it (${st?.text})`);
  });

  await visit('own error while loading', async (page) => {
    await page.route('**/src/world/water.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("kaputt");' }));
    open(page);
  }, async (page) => {
    const st = await until(page, (x) => x.error || x.ready, 10000);
    check(st?.error, `still stops it with a message: ${st?.text}`);
  });

  await visit('graphics lost and back', async (page) => { await openGame(page, srv.base, { quality: 'low' }); }, async (page) => {
    const lose = () => page.evaluate(() => { const gl = window.__glut.G.renderer.three.getContext(); (window.__lose ??= gl.getExtension('WEBGL_lose_context')).loseContext(); });
    await page.evaluate(async () => { const g = window.__glut; await g.start('human', 0, { quality: 'low', god: true }); await g.settle(); g.run(); });
    await wait(300);
    await lose(); await wait(400);
    let st = await boot(page);
    const state = () => page.evaluate(() => ({ state: window.__glut.G.state, time: window.__glut.G.time, menu: !!document.querySelector('.gp-pause__menu') }));
    const a = await state(); await wait(500); const b = await state();
    check(b.state === 'paused' && a.time === b.time, `the world stands still (${b.state})`);
    check(!st.ready && st.note && /wiederhergestellt/.test(st.text) && !st.button, `it is said: ${st.text}`);
    await page.evaluate(() => window.__lose.restoreContext());
    st = await until(page, (x) => x.ready, 8000);
    const c = await state();
    check(st.ready && c.menu, 'after the return the pause menu is open');
    await lose();
    st = await until(page, (x) => x.button, 9000);
    check(st.button && /neu/.test(st.text), `if it does not come back, reloading is offered: ${st.text}`);
  });

  await visit('sound clock stands still after a return', async (page) => {
    await page.addInitScript(() => {
      window.__ctx = [];
      const Real = window.AudioContext, clock = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
      window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__ctx.push(this); } };
      Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get() { return this.frozen ?? clock.get.call(this); } });
    });
    await openGame(page, srv.base, { quality: 'low' });
  }, async (page) => {
    const r = await page.evaluate(async () => {
      const A = window.__glut.G.audio, sleep = (ms) => new Promise((x) => setTimeout(x, ms)), out = {};
      const back = () => document.dispatchEvent(new Event('visibilitychange'));
      A.unlock(); await sleep(300);
      out.first = window.__ctx.length; out.state = A.state;
      back(); await sleep(900); A.unlock();
      out.healthy = window.__ctx.length;
      const c = window.__ctx[0]; let restarts = 0; const s = c.suspend.bind(c); c.suspend = () => { restarts++; return s(); };
      c.frozen = c.currentTime;
      back(); await sleep(1200);
      out.restarts = restarts;
      A.unlock(); await sleep(200);
      out.after = window.__ctx.length; out.end = A.state;
      return out;
    });
    check(r.state === 'running' && r.healthy === 1, `a healthy clock is left alone (${r.state}, ${r.healthy} context)`);
    check(r.restarts === 1 && r.after === 2 && r.end === 'running', `a frozen one is restarted, then replaced at the next tap (${r.restarts} restart, ${r.after} contexts, ${r.end})`);
  });
} finally { srv.stop(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
