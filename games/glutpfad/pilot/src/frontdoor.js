// Everything around the story: title with its view over the village, choice of hero with pictures of the realistic figures, the
// question about the finest quality, settings with the fourth tier, and the closing screen after the chapter.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { CLASSES } from '../../src/combat/classes.js';
import { HERO_NAMES } from '../../src/story/schema.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { button, el, fmtInt, fmtTime, icon, iconFor } from '../../src/ui/kit.js';
import { SLOT_UI } from '../../src/ui/fallback.js';
import { dress, prepareCharacter } from './realCharacter.js';
import { heroPicture, watchFaces } from './faces.js';
import { TIER_NAMES } from './tier.js';
import { ROOMY } from './glb.js';
import { SIZES } from './sizes.js';

const ORDER = ['elf', 'dwarf', 'human'];
/** Where Milo stands on the title screen, where he looks, and the way of the camera around him. */
const VIEW = { at: [174.6, 40], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 };
const LANTERN = { color: 0xffb060, intensity: 15, range: 14, decay: 1.6 };

export function createFrontdoor(page, { run, first, chapter }) {
  const { ui, game } = G, layer = () => document.querySelector('#ui .gp-layer--menu') ?? document.getElementById('ui');
  let title = null, t = 0;

  watchFaces();

  // ───────────────────────────── a screen of its own over everything ─────────────────────────────
  /** @returns {{close():void}} */
  function screen(cls, ...kids) {
    const root = el('section', `gp-screen k1-screen ${cls}`, kids), host = document.getElementById('ui');
    layer().append(root);
    host.classList.add('has-menu');
    root.querySelector('button')?.focus({ preventScroll: true });
    return { root, close() { root.remove(); if (!host.querySelector('.gp-screen')) host.classList.remove('has-menu'); } };
  }
  /** One question with buttons. @returns {Promise<string>} id of the answer */
  function ask(cls, kids, answers) {
    return new Promise((resolve) => {
      const s = screen(`gp-modal ${cls}`, el('div', 'gp-panel gp-modal__panel k1-panel', kids, el('div', 'k1-answers',
        answers.map((a) => { const b = button(a.name, { cls: a.main ? 'gp-button--primary' : '', sound: 'ui_confirm', onClick: () => { s.close(); resolve(a.id); } }); if (a.text) b.append(el('span', 'k1-small', a.text)); return b; }))));
    });
  }

  // ───────────────────────────── title ─────────────────────────────
  function backdrop(level) {
    const [x, z] = VIEW.at, y = level.heightAt(x, z), milo = buildCharacter('halfling');
    milo.group.position.set(x, y, z);
    milo.group.rotation.y = VIEW.yaw;
    milo.anim?.play?.('idle');
    const light = new THREE.PointLight(LANTERN.color, LANTERN.intensity, LANTERN.range, LANTERN.decay);
    (milo.sockets?.lantern ?? milo.group).add(light);
    G.scene.add(milo.group);
    dress(milo)?.setActive(true);
    t = 0;
    title = { level, milo, light, angle: 0, x, y, z };
    return title;
  }
  function titleCamera(rdt) {
    const cam = G.camera, view = G.game.title;
    if (!view || !cam) return;
    t += rdt;
    view.milo.anim?.update?.(rdt);
    const a = Math.sin(t * VIEW.speed) * VIEW.sway, [ex, ey, ez] = VIEW.eye, c = Math.cos(a), s = Math.sin(a);
    const x = view.x + ex * c + ez * s, z = view.z + ez * c - ex * s;
    cam.position.set(x, Math.max(view.y + ey + Math.sin(t * 0.17) * 0.05, view.level.heightAt(x, z) + 0.5), z);
    cam.lookAt(view.x + VIEW.look[0], view.y + VIEW.look[1], view.z + VIEW.look[2]);
    const head = view.milo.real?.bones?.head?.matrixWorld?.elements;
    if (head) page.post.focus = { free: true, subject: { pos: view.milo.group.position, height: view.milo.height, visual: view.milo }, dist: cam.position.distanceTo(new THREE.Vector3(head[12], head[13], head[14])), deep: 0.9, open: 0.45, near: false };
    if (cam.fov !== VIEW.fov) { cam.fov = VIEW.fov; cam.updateProjectionMatrix(); }
  }
  async function titleFlow() {
    const token = game.token;
    for (;;) {
      game.setState('title');
      const showing = ui.showTitle();
      dressTitle();
      const { action } = await showing;
      if (token !== game.token) return;
      if (action === 'continue' && G.profile?.classId) { game.renewFullscreen(); page.playedBy?.(G.profile.classId); await tell(); if (token === game.token) await game.continueGame(); return; }
      const pick = await ui.showClassSelect({ allowBack: true });
      if (token !== game.token) return;
      if (pick?.classId) { page.playedBy?.(pick.classId); prepareCharacter(pick.classId); await tell(); if (token === game.token) await game.newGame(pick.classId, pick.difficulty, chapter); return; }
    }
  }
  /** The title of the game, with one line on what this page is. */
  function dressTitle() {
    const root = document.querySelector('#ui .gp-title');
    if (!root || root.querySelector('.k1-lead')) return;
    root.querySelector('.gp-title__menu')?.before(el('p', 'k1-lead', 'Kapitel 1 · Asche über Distelgrund'));
    const all = [...root.querySelectorAll('.gp-title__menu .gp-button')], find = (name) => all.find((b) => b.textContent.trim() === name), chapters = find('Kapitelauswahl');
    if (chapters) { chapters.hidden = true; Object.defineProperty(chapters, 'hidden', { get: () => true, set() {} }); }            // there is only this one
    find('Neues Spiel')?.classList.add('k1-fresh');
  }

  // ───────────────────────────── quality ─────────────────────────────
  /** Asked once, before the first journey: the finest picture, or the calm one. */
  async function tell() {
    const s = G.settings, q = page.quality.state;
    if (s.askedUltra || q.tier === 'ultra' || !page.post.canUltra || q.tier === 'low') return;
    const answer = await ask('k1-ultra', [el('h2', 'gp-h2', 'Darf es noch schöner sein?'),
      el('p', 'gp-modal__text', 'Mit „Ultra“ bekommst du feineres Licht, weiche Schatten von Sonne und Feuer, Dunst und schärfere Gesichter. Das läuft auf neueren Handys und braucht etwas mehr Akku. Umstellen kannst du jederzeit in den Einstellungen.')],
    [{ id: 'high', name: first ? 'Bei „Hoch“ bleiben' : `Bei „${TIER_NAMES[q.tier] ?? 'Hoch'}“ bleiben` }, { id: 'ultra', name: 'Ultra ausprobieren', main: true, text: `lädt etwa ${ultraMb()} MB mehr` }]);
    remember({ askedUltra: true });
    if (answer === 'ultra') await setQuality('ultra');
  }
  function remember(values) { Object.assign(G.settings, values); G.save.saveSettings(); flag('askedUltra', G.settings.askedUltra); }
  async function setQuality(mode) {
    G.settings.quality = mode;
    G.save.saveSettings();
    await run(() => page.quality.choose(mode));
    if (mode === 'ultra' && page.quality.state.tier !== 'ultra') { G.settings.quality = 'high'; G.save.saveSettings(); }
  }
  G.settings.askedUltra ??= flag('askedUltra');
  G.events.on('settings:changed', () => {
    const want = G.settings.quality;
    if (want === page.quality.state.mode || page.busy) return;
    setQuality(want);
  });
  let options = null;
  const showSettings = ui.showSettings.bind(ui);
  /** The fourth tier beside the three of the game. Its menu knows nothing of it, so the button is put in from here. */
  ui.showSettings = (...a) => { const done = showSettings(...a); addUltra(); return done; };
  const watcher = new MutationObserver(() => addUltra());
  watcher.observe(document.getElementById('ui'), { childList: true, subtree: true });
  function addUltra() {
    const row = [...document.querySelectorAll('#ui .gp-settings .gp-row--seg')].find((r) => r.querySelector('.gp-row__label')?.textContent === 'Grafik'), seg = row?.querySelector('.gp-seg');
    if (!seg || seg.querySelector('.k1-tier')) return;
    const own = [...seg.children];
    if (own[0]) own[0].querySelector('.gp-button__label') ? own[0].querySelector('.gp-button__label').textContent = 'Auto' : own[0].textContent = 'Auto';
    const ultra = button('Ultra', { cls: 'gp-seg__opt k1-tier', onClick: () => { if (!page.post.canUltra) { page.notes.note('Dieses Gerät kann „Ultra“ leider nicht zeichnen.'); return; } G.settings.quality = 'ultra'; remember({ askedUltra: true }); paint(); G.events.emit('settings:changed', { settings: G.settings }); } });
    seg.append(ultra);
    row.classList.add('k1-graphics');
    const hint = el('p', 'gp-sub k1-hint');
    row.after(hint);
    options = { own, ultra, hint };
    for (const b of own) b.addEventListener('click', () => setTimeout(paint, 0));
    paint();
  }
  function paint() {
    if (!options?.ultra.isConnected) return;
    const { mode, tier } = page.quality.state, want = G.settings.quality, on = want === 'ultra';
    options.ultra.setAttribute('aria-pressed', String(on));
    ['auto', 'low', 'medium', 'high'].forEach((id, i) => options.own[i]?.setAttribute('aria-pressed', String(id === want)));
    options.hint.textContent = on ? `Ultra: feines Licht, weiche Schatten, Dunst. Lädt beim ersten Mal etwa ${ultraMb()} MB.` : mode === 'auto' ? `Auto wählt, was flüssig läuft – im Moment „${TIER_NAMES[tier]}“.` : '';
  }

  // ───────────────────────────── choice of hero ─────────────────────────────
  const classSelect = ui.showClassSelect.bind(ui);
  ui.showClassSelect = (o) => {
    // the menu would draw its own, painted portraits a quarter of a second after it opened
    const later = window.setTimeout;
    let done;
    window.setTimeout = (fn, ms, ...rest) => (ms === 250 && rest[0] === 0 ? 0 : later(fn, ms, ...rest));
    try { done = classSelect(o); } finally { window.setTimeout = later; }
    const cards = [...document.querySelectorAll('#ui .gp-select .gp-class')], root = document.querySelector('#ui .gp-select');
    root?.classList.add('k1-select');
    ORDER.filter((id) => CLASSES[id]).forEach((id, i) => heroPicture(id).then((picture) => {
      if (!picture || !cards[i]?.isConnected) return;
      picture.classList.add('gp-class__portrait', 'is-real');
      picture.setAttribute('aria-hidden', 'true');
      cards[i].prepend(picture);
    }));
    // whoever is looked at for a moment is probably chosen: his file is on its way before the journey begins
    let wish = 0;
    cards.forEach((card, i) => card.addEventListener('click', () => { clearTimeout(wish); wish = later(() => { if (card.isConnected) prepareCharacter(ORDER[i]); }, 1500); }));
    return done;
  };

  // ───────────────────────────── after the chapter ─────────────────────────────
  async function finish() {
    const token = game.token, { profile } = G, stats = game.chapterStats(), hero = profile.classId;
    profile.stats.secrets += stats.secrets;
    profile.checkpoint = null;
    for (const key of Object.keys(profile.flags)) if (/^_(cp|c|t):/.test(key)) delete profile.flags[key];
    if (!profile.completed.includes(chapter)) profile.completed.push(chapter);
    profile.flags.finished = true;
    game.run = null;
    G.save.saveProfile();
    G.events.emit('chapter:complete', { stats });
    game.setState('chapterEnd');
    G.audio?.setMusic?.('camp', { fade: 2 });
    const choice = await closing(hero, stats);
    if (token !== game.token) return;
    if (choice === 'again') { await game.newGame(hero, profile.difficulty, chapter); return; }
    if (choice === 'other') {
      for (;;) {
        const pick = await ui.showClassSelect({ allowBack: true });
        if (token !== game.token) return;
        if (pick?.classId) { await game.newGame(pick.classId, pick.difficulty, chapter); return; }
        const next = await closing(hero, stats);
        if (token !== game.token) return;
        if (next === 'again') { await game.newGame(hero, profile.difficulty, chapter); return; }
        if (next === 'title') break;
      }
    }
    await game.toTitle();
  }
  function closing(hero, stats) {
    return new Promise((resolve) => {
      const done = (id) => { s.close(); resolve(id); };
      const fact = (ico, name, value) => el('div', 'gp-stat', icon(ico), el('dt', '', name), el('dd', '', value));
      const loot = (stats.items ?? []).map((x) => (typeof x === 'string' ? G.items?.[x] : x)).filter(Boolean).map((it) => { const chip = el('span', 'gp-lootchip', iconFor({ icon: SLOT_UI.find((s) => s.id === it.slot)?.icon ?? 'item' }), it.name ?? ''); chip.dataset.rarity = it.rarity ?? 'common'; return chip; });
      const points = G.profile?.skillPoints ?? 0;
      const again = button('Noch einmal', { cls: 'gp-button--primary', icon: 'retry', sound: 'ui_confirm', onClick: () => done('again') });
      const s = screen('k1-end', el('div', 'k1-end__inner',
        el('p', 'gp-kicker', 'Kapitel 1 abgeschlossen'), el('h1', 'k1-end__title', 'Das Dorffeuer brennt'),
        el('p', 'k1-end__text', `${HERO_NAMES[hero] ?? 'Ihr'} und Milo ziehen nach Norden. Hinter ihnen leuchtet der Hügel von Distelgrund.`),
        el('dl', 'gp-stats k1-end__stats', fact('hourglass', 'Zeit', fmtTime(stats.time)), fact('sword', 'Besiegte Gegner', fmtInt(stats.kills)), fact('eye', 'Geheimnisse', `${stats.secrets} / ${stats.secretsTotal}`), fact('xp', 'Erfahrung', `+${fmtInt(stats.xp)}`), fact('gold', 'Gold', `+${fmtInt(stats.gold)}`)),
        loot.length ? el('div', 'gp-loot k1-end__loot', el('span', 'gp-kicker', 'Beute'), el('div', 'gp-loot__list', loot)) : null,
        points > 0 ? el('p', 'k1-end__points', `${points === 1 ? 'Ein Fähigkeitspunkt ist' : `${points} Fähigkeitspunkte sind`} noch frei. Einsetzen kannst du sie während der Reise im Pausenmenü.`) : null,
        el('nav', 'k1-end__menu', again, button('Anderer Held', { icon: 'travel', sound: 'ui_confirm', onClick: () => done('other') }), button('Zum Titel', { icon: 'home', onClick: () => done('title') })),
        el('p', 'gp-sub k1-end__note', 'Bisher ist nur dieses Kapitel in der neuen Grafik gebaut. Die Kapitel 2 bis 10 sind noch nicht umgestellt.')));
    });
  }

  const retry = (text) => ask('k1-retry', [el('h2', 'gp-h2', 'Verbindung unterbrochen'), el('p', 'gp-modal__text', text)], [{ id: 'again', name: 'Nochmal versuchen', main: true }]);

  // The title has no chapter selection and no other chapter to go on with: what is there is said by dressTitle().
  return { backdrop, titleCamera, titleFlow, finish, retry, paintQuality: paint, setQuality };
}

/** Megabytes of the finest quality for one journey on this device: from the same list as the loading bar. */
function ultraMb() {
  const all = Object.entries(SIZES).filter(([f]) => f.startsWith('pilot/assets/ultra/')), size = (test) => all.filter(([f]) => test.test(f)).map(([, n]) => n);
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  return Math.max(1, Math.round((sum(size(/\/(world|milo|wicht|speerwicht|knacker)\.glb$/)) + Math.max(0, ...size(/\/(kael|sylwen|hilka)\.glb$/)) + (ROOMY ? sum(size(/world_r/)) : 0)) / 1e6));
}

/** Small answers that the settings of the game do not know (its own reader drops them). */
function flag(name, value) {
  const key = `glutpfad.kapitel1.${name}`;
  try { if (value === undefined) return localStorage.getItem(key) === '1'; localStorage.setItem(key, value ? '1' : '0'); } catch { /* private window */ }
  return !!value;
}
