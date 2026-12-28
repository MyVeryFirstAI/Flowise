// Everything around the story: title with its view over the place of the journey, choice of hero with pictures of the realistic figures, the
// question about the finest quality, settings with the fourth tier, and the closing screens after the chapters.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { CLASSES } from '../../src/combat/classes.js';
import { HERO_NAMES } from '../../src/story/schema.js';
import { getChapter } from '../../src/story/chapters/index.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { button, el, fmtInt, fmtTime, icon, iconFor } from '../../src/ui/kit.js';
import { SLOT_UI } from '../../src/ui/fallback.js';
import { dress, prepareCharacter } from './realCharacter.js';
import { heroPicture, watchFaces } from './faces.js';
import { TIER_NAMES } from './tier.js';
import { ROOMY } from './glb.js';
import { SIZES } from './sizes.js';
import { CHAPTERS, chapterInfo } from './chapters.js';

const LEVEL = 3, PURSE = 80;             // what a hero has who begins with a later chapter: about as much as the way there gives

const noop = async () => {};
const ORDER = ['elf', 'dwarf', 'human'];
const LANTERN = { color: 0xffb060, intensity: 15, range: 14, decay: 1.6 };

export function createFrontdoor(page, { run, first }) {
  const { ui, game } = G, layer = () => document.querySelector('#ui .gp-layer--menu') ?? document.getElementById('ui');
  let title = null, t = 0, wish = null, VIEW = null;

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
    VIEW = chapterInfo().view;                                              // where Milo stands, where he looks, the way of the camera around him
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
  /** Which place the title shows: that of the journey under way. Saves from the time when there was only chapter 1 go on with the next. */
  function whereNext() {
    const p = G.profile, i = p?.chapterIndex ?? 0;
    if (!p?.classId) return 0;
    if (p.flags?.finished && !p.parked && p.completed?.includes(i) && CHAPTERS[i + 1] && !p.completed.includes(i + 1)) { Object.assign(p, { chapterIndex: i + 1, checkpoint: null, atCamp: true }); delete p.flags.finished; G.save.saveProfile(); return i + 1; }
    return CHAPTERS[i] ? i : 0;
  }
  /** Whoever begins with a later chapter has made the way there. */
  function seasoned(index) {
    const p = G.profile;
    if (!index || p.level >= LEVEL) return;
    p.skillPoints = (p.skillPoints ?? 0) + LEVEL - p.level; p.level = LEVEL; p.xp = 0;
    p.gold = Math.max(p.gold ?? 0, PURSE); p.potions = Math.max(p.potions ?? 0, 3);
    G.save.saveProfile();
  }
  const newGame = game.newGame.bind(game);
  game.newGame = async (classId, difficulty, index = 0) => {
    const load = game.loadChapter;
    game.loadChapter = noop;
    try { await newGame(classId, difficulty, index); } finally { game.loadChapter = load; }
    seasoned(index);
    await game.loadChapter(index);
  };
  async function titleFlow() {
    const token = game.token;
    for (;;) {
      G.save?.adoptPending?.();
      whereNext();
      game.setState('title');
      wish = null;
      const showing = ui.showTitle();
      dressTitle();
      const { action } = await showing, index = wish;
      if (token !== game.token) return;
      if (G.profile?.classId && (index !== null || action === 'continue')) {
        game.renewFullscreen(); page.playedBy?.(G.profile.classId);
        await tell();
        if (token !== game.token) return;
        if (index === null) await game.continueGame(); else { seasoned(index); await game.playChapter(index); }
        return;
      }
      const pick = await ui.showClassSelect({ allowBack: true });
      if (token !== game.token) return;
      if (pick?.classId) { page.playedBy?.(pick.classId); prepareCharacter(pick.classId); await tell(); if (token === game.token) await game.newGame(pick.classId, pick.difficulty, index ?? 0); return; }
    }
  }
  /** The title of the game, with one line on where the journey stands, and its own choice of chapters. */
  function dressTitle() {
    const root = document.querySelector('#ui .gp-title');
    if (!root || root.querySelector('.k1-lead')) return;
    const here = CHAPTERS[whereNext()];
    root.querySelector('.gp-title__menu')?.before(el('p', 'k1-lead', `${here.name} · ${here.title}`));
    const all = [...root.querySelectorAll('.gp-title__menu .gp-button')], find = (name) => all.find((b) => b.textContent.trim() === name), chapters = find('Kapitelauswahl'), go = find('Fortsetzen');
    if (chapters) {
      Object.defineProperty(chapters, 'hidden', { get: () => true, set() {} });            // the game's own list knows ten chapters
      chapters.setAttribute('hidden', '');
      const own = button('Kapitel wählen', { cls: 'gp-button--lg k1-chapters', icon: 'book', onClick: async () => {
        const p = G.profile, answer = await ask('k1-pick', [el('h2', 'gp-h2', 'Welches Kapitel?'), el('p', 'gp-modal__text', p?.classId ? 'Stufe, Fähigkeiten und Gepäck nimmst du mit.' : 'Du kannst auch gleich mit dem zweiten Kapitel beginnen. Dein Held ist dann schon etwas erfahrener.')],
          [...CHAPTERS.map((c, i) => ({ id: String(i), name: `${c.name} · ${c.title}`, main: i === whereNext(), text: p?.completed?.includes(i) ? 'abgeschlossen' : '' })), { id: 'back', name: 'Zurück' }]);
        if (answer === 'back') return;
        wish = Number(answer); go?.click();
      } });
      chapters.after(own);
    }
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
  /** As in the finished game (Game.finishChapter), with the chapters that exist here and an own closing screen. */
  async function finish() {
    const token = game.token, { profile } = G, stats = game.chapterStats(), hero = profile.classId, index = game.chapterIndex, { id } = chapterInfo(index), { parked } = profile;
    const next = parked ? parked.chapterIndex : CHAPTERS[index + 1] ? index + 1 : -1, live = () => token === game.token;
    profile.stats.secrets += stats.secrets;
    profile.checkpoint = null;
    for (const key of Object.keys(profile.flags)) if ([`_cp:${id}`, `_c:${id}:`, `_t:${id}:`].some((x) => key.startsWith(x))) delete profile.flags[key];
    if (!profile.completed.includes(index)) profile.completed.push(index);
    if (parked) {
      const cp = parked.checkpoint;
      if (parked.flags && cp) for (const [key, value] of Object.entries(profile.flags)) if (key[0] !== '_' && parked.flags[key] !== value) cp.flags[key] = value;
      Object.assign(profile, { chapterIndex: next, checkpoint: cp, parked: null });
    } else if (next >= 0) { profile.chapterIndex = next; delete profile.flags.finished; } else profile.flags.finished = true;
    profile.atCamp = next >= 0;
    game.run = null;
    G.save.saveProfile();
    G.events.emit('chapter:complete', { stats });
    game.setState('chapterEnd');
    G.audio?.setMusic?.('camp', { fade: 2 });
    for (;;) {
      const choice = await closing(hero, stats, index, next);
      if (!live()) return;
      if (choice === 'next') { if (await game.camp(getChapter(next))) await game.loadChapter(next, { fromCheckpoint: !!parked }); return; }
      if (choice === 'again') { profile.atCamp = false; await game.playChapter(index); return; }
      if (choice === 'title') break;
      const pick = await ui.showClassSelect({ allowBack: true });
      if (!live()) return;
      if (pick?.classId) { await game.newGame(pick.classId, pick.difficulty, index); return; }
    }
    await game.toTitle();
  }
  function closing(hero, stats, index, next) {
    const info = chapterInfo(index), ahead = CHAPTERS[next];
    return new Promise((resolve) => {
      const done = (id) => { s.close(); resolve(id); };
      const fact = (ico, name, value) => el('div', 'gp-stat', icon(ico), el('dt', '', name), el('dd', '', value));
      const loot = (stats.items ?? []).map((x) => (typeof x === 'string' ? G.items?.[x] : x)).filter(Boolean).map((it) => { const chip = el('span', 'gp-lootchip', iconFor({ icon: SLOT_UI.find((s) => s.id === it.slot)?.icon ?? 'item' }), it.name ?? ''); chip.dataset.rarity = it.rarity ?? 'common'; return chip; });
      const points = G.profile?.skillPoints ?? 0;
      const onward = ahead ? button(`Weiter: ${ahead.name}`, { cls: 'gp-button--primary', icon: 'travel', sound: 'ui_confirm', onClick: () => done('next') }) : null;
      const again = button('Noch einmal', { cls: ahead ? '' : 'gp-button--primary', icon: 'retry', sound: 'ui_confirm', onClick: () => done('again') });
      const s = screen('k1-end', el('div', 'k1-end__inner',
        el('p', 'gp-kicker', `${info.name} abgeschlossen`), el('h1', 'k1-end__title', info.end.title),
        el('p', 'k1-end__text', info.end.text(HERO_NAMES[hero] ?? 'Dein Held')),
        el('dl', 'gp-stats k1-end__stats', fact('hourglass', 'Zeit', fmtTime(stats.time)), fact('sword', 'Besiegte Gegner', fmtInt(stats.kills)), fact('eye', 'Geheimnisse', `${stats.secrets} / ${stats.secretsTotal}`), fact('xp', 'Erfahrung', `+${fmtInt(stats.xp)}`), fact('gold', 'Gold', `+${fmtInt(stats.gold)}`)),
        loot.length ? el('div', 'gp-loot k1-end__loot', el('span', 'gp-kicker', 'Beute'), el('div', 'gp-loot__list', loot)) : null,
        points > 0 ? el('p', 'k1-end__points', `${points === 1 ? 'Ein Fähigkeitspunkt ist' : `${points} Fähigkeitspunkte sind`} noch frei. Einsetzen kannst du sie während der Reise im Pausenmenü.`) : null,
        el('nav', 'k1-end__menu', onward, again, button('Anderer Held', { icon: 'travel', sound: 'ui_confirm', onClick: () => done('other') }), button('Zum Titel', { icon: 'home', onClick: () => done('title') })),
        el('p', 'gp-sub k1-end__note', ahead ? 'Dein Fortschritt ist gespeichert.' : `Weiter reicht die neue Grafik noch nicht: ${CHAPTERS.length + 1 < 10 ? `Die Kapitel ${CHAPTERS.length + 1} bis 10 sind` : 'Kapitel 10 ist'} noch nicht umgestellt.`)));
    });
  }

  const retry = (text) => ask('k1-retry', [el('h2', 'gp-h2', 'Verbindung unterbrochen'), el('p', 'gp-modal__text', text)], [{ id: 'again', name: 'Nochmal versuchen', main: true }]);

  return { whereNext, backdrop, titleCamera, titleFlow, finish, retry, paintQuality: paint, setQuality };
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
